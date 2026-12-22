/**
 * `data-*` for the shared stories and a script in a browser. react-native-web
 * takes them only through `dataSet`, which a device ignores.
 */
export function webData(dataSet: Record<string, string>): object {
  return { dataSet };
}
