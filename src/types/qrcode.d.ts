declare module "qrcode" {
  export function toBuffer(
    text: string,
    options?: { width?: number; margin?: number }
  ): Promise<Buffer>;
}
