/** The month someone joined, as profiles show it: "Nov ’26". */
export function formatJoined(date: Date): string {
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  return `${month} ’${String(date.getFullYear()).slice(-2)}`;
}
