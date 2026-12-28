// Terrain relief bake. erode: droplet erosion of a height grid (heights in metres, square cells), leaving locked cells alone.
// ao: share of the sky each cell can see, from the highest horizon in 8 directions.
// usage: erode erode in.f32 lock.u8 nx nz cell drops out.f32 | erode ao in.f32 nx nz cell out.u8
// build: gcc -O3 -march=native -ffast-math -fopenmp tools/erode.c -o erode -lm
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
static int nx, nz; static float *H;
static uint32_t rs = 2463534242u; static float rnd(void) { rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; return (rs & 0xffffff) / 16777216.f; }
int main(int argc, char **argv) {
  if (argc < 7) { fprintf(stderr, "usage: erode erode in lock nx nz cell drops out | erode ao in nx nz cell out\n"); return 1; }
  int ao = argv[1][0] == 'a'; nx = atoi(argv[ao ? 3 : 4]); nz = atoi(argv[ao ? 4 : 5]); float cell = atof(argv[ao ? 5 : 6]); size_t n = (size_t)nx * nz;
  H = malloc(n * 4); FILE *f = fopen(argv[2], "rb"); if (!f || fread(H, 4, n, f) != n) { fprintf(stderr, "cannot read heights\n"); return 1; } fclose(f);
  if (ao) { uint8_t *o = malloc(n); static const int D[8][2] = {{1,0},{1,1},{0,1},{-1,1},{-1,0},{-1,-1},{0,-1},{1,-1}}, S[9] = {1, 2, 3, 5, 8, 12, 18, 27, 40};
    #pragma omp parallel for schedule(dynamic, 16)
    for (int z = 0; z < nz; z++) for (int x = 0; x < nx; x++) { float h = H[(size_t)z * nx + x], sum = 0;
      for (int d = 0; d < 8; d++) { float best = 0, len = cell * sqrtf((float)(D[d][0] * D[d][0] + D[d][1] * D[d][1]));
        for (int s = 0; s < 9; s++) { int px = x + D[d][0] * S[s], pz = z + D[d][1] * S[s]; if (px < 0 || pz < 0 || px >= nx || pz >= nz) break; float t = (H[(size_t)pz * nx + px] - h) / (len * S[s]); if (t > best) best = t; }
        sum += best / sqrtf(1 + best * best); }
      o[(size_t)z * nx + x] = (uint8_t)(255 * (1 - sum / 8) + 0.5f); }
    f = fopen(argv[6], "wb"); fwrite(o, 1, n, f); fclose(f); return 0; }
  uint8_t *lock = malloc(n); f = fopen(argv[3], "rb"); if (!f || fread(lock, 1, n, f) != n) { fprintf(stderr, "cannot read lock\n"); return 1; } fclose(f);
  long drops = atol(argv[7]); for (size_t i = 0; i < n; i++) H[i] /= cell;                       // heights in cells, so slopes are true
  const float inertia = 0.06f, capK = 0.45f, minCap = 0.01f, erodeK = 0.32f, depK = 0.3f, evap = 0.012f, grav = 4; const int life = 90, R = 3;
  float W[7][7], ws = 0; for (int j = -R; j <= R; j++) for (int i = -R; i <= R; i++) { float w = fmaxf(0, R - sqrtf(i * i + j * j)); W[j + R][i + R] = w; ws += w; }
  for (long d = 0; d < drops; d++) { float px = rnd() * (nx - 2), pz = rnd() * (nz - 2); if (H[(size_t)pz * nx + (int)px] * cell < 4) continue;   // rain falls on land
    float dx = 0, dz = 0, speed = 1, water = 1, sed = 0;
    for (int s = 0; s < life; s++) { int ix = (int)px, iz = (int)pz; float u = px - ix, v = pz - iz; size_t k = (size_t)iz * nx + ix;
      float a = H[k], b = H[k + 1], c = H[k + nx], e = H[k + nx + 1], gx = (b - a) * (1 - v) + (e - c) * v, gz = (c - a) * (1 - u) + (e - b) * u, h0 = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v;
      dx = dx * inertia - gx * (1 - inertia); dz = dz * inertia - gz * (1 - inertia); float l = sqrtf(dx * dx + dz * dz); if (l < 1e-8f) break; dx /= l; dz /= l; px += dx; pz += dz;
      if (px < R + 1 || pz < R + 1 || px >= nx - R - 2 || pz >= nz - R - 2) break;
      int jx = (int)px, jz = (int)pz; float u1 = px - jx, v1 = pz - jz; size_t k1 = (size_t)jz * nx + jx; float h1 = H[k1] * (1 - u1) * (1 - v1) + H[k1 + 1] * u1 * (1 - v1) + H[k1 + nx] * (1 - u1) * v1 + H[k1 + nx + 1] * u1 * v1, dh = h1 - h0;
      if (h1 * cell < 0.5f) break;                                                               // reached the sea
      float cap = fmaxf(-dh * speed * water * capK, minCap);
      if (sed > cap || dh > 0) { float dep = dh > 0 ? fminf(dh, sed) : (sed - cap) * depK; sed -= dep; if (!lock[k]) { H[k] += dep * (1 - u) * (1 - v); H[k + 1] += dep * u * (1 - v); H[k + nx] += dep * (1 - u) * v; H[k + nx + 1] += dep * u * v; } }
      else { float take = fminf((cap - sed) * erodeK, -dh);
        for (int j = -R; j <= R; j++) for (int i = -R; i <= R; i++) { size_t q = (size_t)(iz + j) * nx + ix + i; if (lock[q]) continue; float w = W[j + R][i + R] / ws, t = fminf(H[q] - 0.3f / cell, take * w); if (t > 0) { H[q] -= t; sed += t; } } }
      speed = sqrtf(fmaxf(speed * speed - dh * grav, 0.01f)); water *= 1 - evap; } }
  for (int it = 0; it < 6; it++) for (int z = 1; z < nz - 1; z++) for (int x = 1; x < nx - 1; x++) { size_t k = (size_t)z * nx + x; if (lock[k]) continue;   // loose slopes settle to about 42 degrees
    static const int O[4][2] = {{1,0},{-1,0},{0,1},{0,-1}}; for (int o = 0; o < 4; o++) { size_t q = k + O[o][0] + (size_t)O[o][1] * nx; float dd = H[k] - H[q] - 0.9f; if (dd > 0 && !lock[q]) { H[k] -= dd * 0.25f; H[q] += dd * 0.25f; } } }
  for (size_t i = 0; i < n; i++) H[i] *= cell; f = fopen(argv[8], "wb"); fwrite(H, 4, n, f); fclose(f); return 0;
}
