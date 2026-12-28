// Ray-traced ambient occlusion and texture-space maps for one aircraft model.
// in:  mesh dump (int32 nv, nt; float pos[3nv], nrm[3nv], uv[2nv]; uint32 idx[3nt])
// out: <prefix>.ao (float per vertex: share of the sky hemisphere a vertex can see) and, with a size,
//      <prefix>.map (float32 size*size*7: position xyz, normal xyz, occlusion) and <prefix>.mask (uint8: 1 where a triangle covers the texel)
// usage: bake mesh.bin prefix [rays=128] [reach=6] [size=0] [vertex-ao-file]
// build: gcc -O3 -march=native -ffast-math -fopenmp tools/bake.c -o bake -lm
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
typedef struct { float x, y, z; } V;
static V sub(V a, V b) { return (V){a.x - b.x, a.y - b.y, a.z - b.z}; }
static V cross(V a, V b) { return (V){a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static int nv, nt, G[3]; static V *P, *N, lo, hi; static float *UV, cell; static uint32_t *I; static int *start, *list;
static int cellOf(float v, float l, int n) { int c = (int)((v - l) / cell); return c < 0 ? 0 : c >= n ? n - 1 : c; }
static void grid(void) { // triangles filed by the cells their bounding box touches
  lo = hi = P[0]; for (int i = 1; i < nv; i++) { V p = P[i]; if (p.x < lo.x) lo.x = p.x; if (p.y < lo.y) lo.y = p.y; if (p.z < lo.z) lo.z = p.z; if (p.x > hi.x) hi.x = p.x; if (p.y > hi.y) hi.y = p.y; if (p.z > hi.z) hi.z = p.z; }
  float ext = fmaxf(hi.x - lo.x, fmaxf(hi.y - lo.y, hi.z - lo.z)); cell = ext / 96; G[0] = (int)((hi.x - lo.x) / cell) + 1; G[1] = (int)((hi.y - lo.y) / cell) + 1; G[2] = (int)((hi.z - lo.z) / cell) + 1;
  int nc = G[0] * G[1] * G[2]; start = calloc(nc + 1, sizeof(int));
  for (int pass = 0; pass < 2; pass++) {
    for (int t = 0; t < nt; t++) { V a = P[I[3 * t]], b = P[I[3 * t + 1]], c = P[I[3 * t + 2]];
      int x0 = cellOf(fminf(a.x, fminf(b.x, c.x)), lo.x, G[0]), x1 = cellOf(fmaxf(a.x, fmaxf(b.x, c.x)), lo.x, G[0]), y0 = cellOf(fminf(a.y, fminf(b.y, c.y)), lo.y, G[1]), y1 = cellOf(fmaxf(a.y, fmaxf(b.y, c.y)), lo.y, G[1]), z0 = cellOf(fminf(a.z, fminf(b.z, c.z)), lo.z, G[2]), z1 = cellOf(fmaxf(a.z, fmaxf(b.z, c.z)), lo.z, G[2]);
      for (int z = z0; z <= z1; z++) for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) { int ci = (z * G[1] + y) * G[0] + x; if (pass) list[--start[ci]] = t; else start[ci]++; } }
    if (!pass) { for (int i = 0, s = 0; i <= nc; i++) { s += i < nc ? start[i] : 0; start[i] = i < nc ? s : s; } list = malloc(sizeof(int) * (start[nc] + 1)); } }
}
static int hitTri(V o, V d, int t, float tmax) { V a = P[I[3 * t]], e1 = sub(P[I[3 * t + 1]], a), e2 = sub(P[I[3 * t + 2]], a), p = cross(d, e2); float det = dot(e1, p); if (fabsf(det) < 1e-12f) return 0;
  float inv = 1 / det; V s = sub(o, a); float u = dot(s, p) * inv; if (u < 0 || u > 1) return 0; V q = cross(s, e1); float v = dot(d, q) * inv; if (v < 0 || u + v > 1) return 0; float tt = dot(e2, q) * inv; return tt > 1e-3f && tt < tmax; }
static int blocked(V o, V d, float reach) { // walk the grid along the ray; any hit within reach blocks it
  float t = 0, tEnd = reach, od[3] = {o.x, o.y, o.z}, dd[3] = {d.x, d.y, d.z}, l[3] = {lo.x, lo.y, lo.z}, h[3] = {hi.x, hi.y, hi.z};
  for (int k = 0; k < 3; k++) { if (fabsf(dd[k]) < 1e-9f) { if (od[k] < l[k] || od[k] > h[k]) return 0; continue; } float a = (l[k] - od[k]) / dd[k], b = (h[k] - od[k]) / dd[k]; if (a > b) { float s = a; a = b; b = s; } if (a > t) t = a; if (b < tEnd) tEnd = b; }
  if (t > tEnd) return 0;
  int c[3], step[3]; float next[3], delta[3];
  for (int k = 0; k < 3; k++) { float p = od[k] + dd[k] * (t + 1e-5f); c[k] = cellOf(p, l[k], G[k]); step[k] = dd[k] > 0 ? 1 : -1; delta[k] = fabsf(dd[k]) < 1e-9f ? 1e30f : cell / fabsf(dd[k]); next[k] = fabsf(dd[k]) < 1e-9f ? 1e30f : (l[k] + (c[k] + (dd[k] > 0)) * cell - od[k]) / dd[k]; }
  for (;;) { int ci = (c[2] * G[1] + c[1]) * G[0] + c[0]; for (int i = start[ci]; i < start[ci + 1]; i++) if (hitTri(o, d, list[i], reach)) return 1;
    int k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : (next[1] < next[2] ? 1 : 2); if (next[k] > tEnd) return 0; c[k] += step[k]; if (c[k] < 0 || c[k] >= G[k]) return 0; next[k] += delta[k]; }
}
static uint32_t rng(uint32_t *s) { *s ^= *s << 13; *s ^= *s >> 17; *s ^= *s << 5; return *s; }
int main(int argc, char **argv) {
  if (argc < 3) { fprintf(stderr, "usage: bake mesh.bin prefix [rays] [reach] [size] [vertex-ao-file]\n"); return 1; }
  int rays = argc > 3 ? atoi(argv[3]) : 128, size = argc > 5 ? atoi(argv[5]) : 0; float reach = argc > 4 ? atof(argv[4]) : 6; char name[512];
  FILE *f = fopen(argv[1], "rb"); if (!f || fread(&nv, 4, 1, f) != 1 || fread(&nt, 4, 1, f) != 1) { fprintf(stderr, "cannot read %s\n", argv[1]); return 1; }
  P = malloc(12 * nv); N = malloc(12 * nv); UV = malloc(8 * nv); I = malloc(12 * nt);
  if (fread(P, 12, nv, f) != nv || fread(N, 12, nv, f) != nv || fread(UV, 8, nv, f) != nv || fread(I, 12, nt, f) != nt) { fprintf(stderr, "short file\n"); return 1; } fclose(f);
  float *ao = malloc(4 * nv);
  if (argc > 6) { f = fopen(argv[6], "rb"); if (!f || fread(ao, 4, nv, f) != nv) { fprintf(stderr, "cannot read %s\n", argv[6]); return 1; } fclose(f); }
  else { grid();
    #pragma omp parallel for schedule(dynamic, 256)
    for (int i = 0; i < nv; i++) { V n = N[i], o = {P[i].x + n.x * 0.02f, P[i].y + n.y * 0.02f, P[i].z + n.z * 0.02f}, t = fabsf(n.y) < 0.9f ? (V){0, 1, 0} : (V){1, 0, 0}, b = cross(n, t); float bl = 1 / sqrtf(dot(b, b)); b = (V){b.x * bl, b.y * bl, b.z * bl}; t = cross(b, n);
      uint32_t s = 2463534242u ^ (i * 2654435761u); int open = 0;
      for (int r = 0; r < rays; r++) { float u1 = (r + (rng(&s) & 0xffff) / 65536.f) / rays, u2 = (rng(&s) & 0xffffff) / 16777216.f, rad = sqrtf(u1), ph = 6.2831853f * u2, x = rad * cosf(ph), y = rad * sinf(ph), z = sqrtf(1 - u1); // cosine-weighted
        V d = {t.x * x + b.x * y + n.x * z, t.y * x + b.y * y + n.y * z, t.z * x + b.z * y + n.z * z}; open += !blocked(o, d, reach); }
      ao[i] = (float)open / rays; }
    snprintf(name, 512, "%s.ao", argv[2]); f = fopen(name, "wb"); fwrite(ao, 4, nv, f); fclose(f); }
  if (size) { float *m = calloc((size_t)size * size * 7, 4); uint8_t *mask = calloc((size_t)size * size, 1);
    for (int pass = 0; pass < 2; pass++) // second pass with a half-texel margin fills the island edges the first one left
      for (int t = 0; t < nt; t++) { int ia = I[3 * t], ib = I[3 * t + 1], ic = I[3 * t + 2]; float ax = UV[2 * ia] * size, ay = UV[2 * ia + 1] * size, bx = UV[2 * ib] * size, by = UV[2 * ib + 1] * size, cx = UV[2 * ic] * size, cy = UV[2 * ic + 1] * size;
        float area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (fabsf(area) < 1e-9f) continue; float tol = pass ? -0.75f / sqrtf(fabsf(area)) : 0;
        int x0 = (int)floorf(fminf(ax, fminf(bx, cx)) - pass), x1 = (int)ceilf(fmaxf(ax, fmaxf(bx, cx)) + pass), y0 = (int)floorf(fminf(ay, fminf(by, cy)) - pass), y1 = (int)ceilf(fmaxf(ay, fmaxf(by, cy)) + pass);
        if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 >= size) x1 = size - 1; if (y1 >= size) y1 = size - 1;
        for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) { size_t k = (size_t)y * size + x; if (mask[k]) continue; float px = x + 0.5f, py = y + 0.5f;
          float w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, w2 = 1 - w0 - w1; if (w0 < tol || w1 < tol || w2 < tol) continue;
          float *o = m + k * 7; V a = P[ia], b = P[ib], c = P[ic], na = N[ia], nb = N[ib], nc = N[ic];
          o[0] = a.x * w0 + b.x * w1 + c.x * w2; o[1] = a.y * w0 + b.y * w1 + c.y * w2; o[2] = a.z * w0 + b.z * w1 + c.z * w2;
          float nx = na.x * w0 + nb.x * w1 + nc.x * w2, ny = na.y * w0 + nb.y * w1 + nc.y * w2, nz = na.z * w0 + nb.z * w1 + nc.z * w2, nl = 1 / sqrtf(nx * nx + ny * ny + nz * nz + 1e-20f);
          o[3] = nx * nl; o[4] = ny * nl; o[5] = nz * nl; o[6] = ao[ia] * w0 + ao[ib] * w1 + ao[ic] * w2; mask[k] = 1 + pass; } }
    snprintf(name, 512, "%s.map", argv[2]); f = fopen(name, "wb"); fwrite(m, 28, (size_t)size * size, f); fclose(f);
    snprintf(name, 512, "%s.mask", argv[2]); f = fopen(name, "wb"); fwrite(mask, 1, (size_t)size * size, f); fclose(f); }
  return 0;
}
