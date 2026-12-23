/** The props of the save modal's preview, shared by the web and native `PreviewBox` (FUT-7936). */
export interface PreviewBoxProps {
  preview: { filters: string[]; columns: string[]; sort: string[] };
  testIdPrefix: string;
}
