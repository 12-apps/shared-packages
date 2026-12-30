/** What a notice's link takes beside its address, in a browser and on a device. */
export interface LinkPress {
  onClick?: (event: { preventDefault: () => void }) => void;
}
