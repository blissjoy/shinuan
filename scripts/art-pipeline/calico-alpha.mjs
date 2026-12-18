/** #259. Mutate only the two decoded, equal-size RGBA patch buffers. */
export function separateCalico(a, b, base) {
  function set(layer, i, alpha) {
    const data = layer.data;
    if (data[i] === alpha) return;
    data[i] = alpha;
    if (!alpha) data.fill(0, i - 3, i);
  }
  for (let i = 3; i < base.data.length; i += 4) {
    // Keep the stronger original patch. B is painted last and wins ties.
    const x = a.data[i], y = b.data[i], cap = base.data[i];
    set(a, i, x > y ? Math.min(x, cap) : 0);
    set(b, i, y >= x ? Math.min(y, cap) : 0);
  }
}
