// Same as Map.groupBy, which only exists from Node 21. This app supports Node 20.
export function groupBy(list, key) {
  const groups = new Map();
  for (const x of list) {
    const k = key(x);
    if (groups.has(k)) groups.get(k).push(x);
    else groups.set(k, [x]);
  }
  return groups;
}
