/**
 * The first `length` bytes of `file`. `Blob.arrayBuffer()` where the browser has it, a
 * `FileReader` where it does not (Safari before 14, and jsdom). Rejects when the file
 * cannot be read: a file deleted or moved after it was picked, or one on a lost drive.
 */
export function readHead(file: Blob, length: number): Promise<Uint8Array> {
  const head = file.slice(0, length);
  if (typeof head.arrayBuffer === 'function') return head.arrayBuffer().then((buffer) => new Uint8Array(buffer));
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('The file could not be read.'));
    reader.readAsArrayBuffer(head);
  });
}
