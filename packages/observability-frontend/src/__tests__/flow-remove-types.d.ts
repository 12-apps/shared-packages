/** The package ships no types; this is the one call `./react-native-url` makes. */
declare module "flow-remove-types" {
  export default function flowRemoveTypes(source: string, options?: { all?: boolean }): { toString(): string };
}
