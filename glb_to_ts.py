"""GLB (glTF 2.0 binary) -> sadeleştirilmiş üçgen modeli -> TypeScript dosyası.

Kullanım: python3 -I glb_to_ts.py girdi.glb cikti.ts [hucre]
- Kütüphanesiz GLB okuma (json + struct)
- Köşe kümeleme + QEM (her hücre için en iyi temsilci nokta) ile sadeleştirme
- Her üçgenin rengi, doku (texture) görüntüsünden örneklenir
"""
import io
import json
import struct
import sys

import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
cell = float(sys.argv[3]) if len(sys.argv) > 3 else 0.06

data = open(src, "rb").read()
magic, ver, total = struct.unpack_from("<III", data, 0)
assert magic == 0x46546C67, "GLB değil"
jlen, jtype = struct.unpack_from("<II", data, 12)
gltf = json.loads(data[20:20 + jlen])
boff = 20 + jlen
blen, btype = struct.unpack_from("<II", data, boff)
binb = data[boff + 8: boff + 8 + blen]


def view(i):
    v = gltf["bufferViews"][i]
    o = v.get("byteOffset", 0)
    return binb[o: o + v["byteLength"]]


def acc(i):
    a = gltf["accessors"][i]
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
    dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a["componentType"]]
    raw = view(a["bufferView"])[a.get("byteOffset", 0):]
    arr = np.frombuffer(raw, dtype=dt, count=a["count"] * n)
    return arr.reshape(a["count"], n) if n > 1 else arr


P_all, I_all, C_all = [], [], []
base = 0
for mesh in gltf["meshes"]:
    for prim in mesh["primitives"]:
        P = acc(prim["attributes"]["POSITION"]).astype(np.float64)
        I = acc(prim["indices"]).astype(np.int64).reshape(-1, 3)
        uv = acc(prim["attributes"]["TEXCOORD_0"]) if "TEXCOORD_0" in prim["attributes"] else None
        mat = gltf["materials"][prim.get("material", 0)]
        pbr = mat.get("pbrMetallicRoughness", {})
        factor = np.array(pbr.get("baseColorFactor", [1, 1, 1, 1])[:3])
        cols = np.tile(factor * 255, (len(I), 1))
        if uv is not None and "baseColorTexture" in pbr:
            img_i = gltf["textures"][pbr["baseColorTexture"]["index"]]["source"]
            img = Image.open(io.BytesIO(view(gltf["images"][img_i]["bufferView"]))).convert("RGB")
            tex = np.asarray(img).astype(np.float64)
            h, w = tex.shape[:2]
            cuv = uv[I].mean(axis=1)
            # 3 nokta örnekle (köşelere yakın + merkez) ve ortala
            acc_c = np.zeros((len(I), 3))
            for wts in ([1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]):
                q = (uv[I] * np.array(wts)[None, :, None]).sum(axis=1)
                x = np.clip((q[:, 0] % 1) * w, 0, w - 1).astype(int)
                y = np.clip((q[:, 1] % 1) * h, 0, h - 1).astype(int)
                acc_c += tex[y, x]
            cols = acc_c / 4 * factor
        P_all.append(P)
        I_all.append(I + base)
        C_all.append(cols)
        base += len(P)

P = np.concatenate(P_all)
I = np.concatenate(I_all)
C = np.concatenate(C_all)
print("orijinal:", len(P), "köşe,", len(I), "üçgen")

# --- yüz düzlemleri ve alanları ---
a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
n = np.cross(b - a, c - a)
area = np.linalg.norm(n, axis=1) / 2
nn = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
d = -(nn * a).sum(axis=1)
plane = np.concatenate([nn, d[:, None]], axis=1)

# --- köşe kümeleme ---
key = np.floor(P / cell).astype(np.int64)
_, cid, counts = np.unique(key, axis=0, return_inverse=True, return_counts=True)
cid = cid.reshape(-1)
K = cid.max() + 1
# QEM: her hücre için Q = Σ alan·(p pᵀ)
Q = np.zeros((K, 4, 4))
outer = plane[:, :, None] * plane[:, None, :] * area[:, None, None]
for j in range(3):
    np.add.at(Q, cid[I[:, j]], outer)
mean = np.zeros((K, 3))
np.add.at(mean, cid, P)
mean /= counts[:, None]
rep = mean.copy()
for k in range(K):
    A = Q[k, :3, :3]
    bb = -Q[k, :3, 3]
    if np.linalg.cond(A) < 1e4:
        x = np.linalg.solve(A, bb)
        if np.all(np.abs(x - mean[k]) < cell * 1.2):
            rep[k] = x

T = cid[I]
ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
T, Cc, Ar = T[ok], C[ok], area[ok]
# aynı üç köşeli üçgenleri birleştir (alan ağırlıklı renk)
keyt = np.sort(T, axis=1)
_, inv = np.unique(keyt, axis=0, return_inverse=True)
inv = inv.reshape(-1)
M = inv.max() + 1
first = np.full(M, -1)
for i, g in enumerate(inv):
    if first[g] < 0:
        first[g] = i
csum = np.zeros((M, 3))
wsum = np.zeros(M)
np.add.at(csum, inv, Cc * Ar[:, None])
np.add.at(wsum, inv, Ar)
Tout = T[first]
Cout = csum / np.maximum(wsum[:, None], 1e-12)
# kullanılan köşeleri yeniden numarala
used = np.unique(Tout)
remap = -np.ones(K, dtype=np.int64)
remap[used] = np.arange(len(used))
V = rep[used]
Tout = remap[Tout]
print("sade:", len(V), "köşe,", len(Tout), "üçgen")

# --- gltf (Y yukarı, Z ileri?) -> bizim eksen: x ileri, y sol, z yukarı ---
ext = V.max(0) - V.min(0)
long_ax = int(np.argmax([ext[0], 0, ext[2]]))  # uzun eksen x veya z
if long_ax == 2:
    X, Y, Z = V[:, 2], V[:, 0], V[:, 1]
else:
    X, Y, Z = V[:, 0], -V[:, 2], V[:, 1]
Z = Z - Z.min()
X = X - (X.max() + X.min()) / 2
Y = Y - (Y.max() + Y.min()) / 2
L = X.max() - X.min()
s = 4.6 / L  # gerçek boy: 4,6 m
Vt = np.stack([X * s, Y * s, Z * s], axis=1)
print("boyut (m):", Vt.max(0) - Vt.min(0))

vflat = np.round(Vt * 100).astype(int).flatten().tolist()  # cm
tflat = Tout.flatten().tolist()
cflat = np.clip(np.round(Cout), 0, 255).astype(int).flatten().tolist()
with open(dst, "w") as f:
    f.write("// Otomatik üretildi: Black Crossover SUV (Mint, CC0 1.0) — sadeleştirilmiş model.\n")
    f.write("// v: köşeler (santimetre, x ileri, y sol, z yukarı) · t: üçgenler (köşe numaraları) · c: üçgen renkleri (RGB)\n")
    f.write('import type { Mesh } from "./engine";\n')
    f.write(f"export const SUV: Mesh | null = {{ v: {json.dumps(vflat, separators=(',', ':'))}, t: {json.dumps(tflat, separators=(',', ':'))}, c: {json.dumps(cflat, separators=(',', ':'))} }};\n")
print("yazıldı:", dst)
