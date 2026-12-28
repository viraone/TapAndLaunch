export function shouldSendOnEnter(input: {
  key: string;
  shiftKey: boolean;
  isComposing: boolean;
  finePointer: boolean;
}): boolean {
  return (
    input.key === "Enter" &&
    !input.shiftKey &&
    !input.isComposing &&
    input.finePointer
  );
}
