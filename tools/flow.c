// Where rain runs off a height grid. Floods the land from the sea (and from whatever `sink` marks) upward, so every hollow is filled to its brim, then lets each cell drain down the steepest way.
// usage: flow heights.f32 sink.u8 nx nz out     writes out.area (f32: cells that drain through here), out.to (i32: where to, -1 at the end), out.fill (f32: the filled land)
// build: gcc -O3 tools/flow.c -o flow
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float h; int i; } N; static N *q; static int n = 0, nx, nz;
static void push(float h, int i) { int k = n++; while (k) { int p = (k - 1) / 2; if (q[p].h <= h) break; q[k] = q[p]; k = p; } q[k].h = h; q[k].i = i; }
static N pop(void) { N r = q[0], l = q[--n]; int k = 0; for (;;) { int c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && q[c + 1].h < q[c].h) c++; if (q[c].h >= l.h) break; q[k] = q[c]; k = c; } q[k] = l; return r; }
static void save(const char *o, const char *e, void *d, int T) { char s[999]; snprintf(s, 999, "%s.%s", o, e); FILE *f = fopen(s, "wb"); fwrite(d, 4, T, f); fclose(f); }
int main(int c, char **v) { if (c < 6) return 1; nx = atoi(v[3]); nz = atoi(v[4]); int T = nx * nz, m = 0; float *H = malloc(T * 4), *F = malloc(T * 4), *A = malloc(T * 4); q = malloc(T * sizeof(N)); int *to = malloc(T * 4), *ord = malloc(T * 4); unsigned char *sink = malloc(T), *seen = calloc(T, 1);
  FILE *f = fopen(v[1], "rb"); if (!f || fread(H, 4, T, f) != (size_t)T) return 1; fclose(f); f = fopen(v[2], "rb"); if (!f || fread(sink, 1, T, f) != (size_t)T) return 1; fclose(f);
  #define OFF(X, Z) ((X) < 0 || (Z) < 0 || (X) >= nx || (Z) >= nz)
  #define ROUND for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) if ((a || b) && !OFF(x + a, z + b))
  for (int i = 0; i < T; i++) { int x = i % nx, z = i / nx, rim = !x || !z || x == nx - 1 || z == nz - 1; to[i] = -1; F[i] = H[i]; if (!(sink[i] || rim)) continue; seen[i] = 1; ROUND if (!sink[i + a + b * nx]) rim = 1; if (rim) push(H[i], i); }
  while (n) { N p = pop(); int i = p.i, x = i % nx, z = i / nx; F[i] = p.h; ord[m++] = i; ROUND { int k = i + a + b * nx; if (seen[k]) continue; seen[k] = 1; to[k] = i; push(H[k] > p.h + 0.0002f ? H[k] : p.h + 0.0002f, k); } }
  for (int k = 0; k < m; k++) { int i = ord[k], x = i % nx, z = i / nx; if (to[i] < 0) continue; float best = 0; ROUND { int j = i + a + b * nx; float s = (F[i] - F[j]) / (a && b ? 1.4142f : 1); if (F[j] < F[i] && s > best) { best = s; to[i] = j; } } }
  for (int i = 0; i < T; i++) A[i] = !sink[i]; for (int k = m - 1; k >= 0; k--) if (to[ord[k]] >= 0) A[to[ord[k]]] += A[ord[k]];
  save(v[5], "area", A, T); save(v[5], "to", to, T); save(v[5], "fill", F, T); return 0; }
