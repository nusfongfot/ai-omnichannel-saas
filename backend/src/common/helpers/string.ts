function chunkText(text: string, chunkSize = 800, overlap = 150): string[] {
  const cleanTextToOneLine = text.replace(/\s+/g, ' ').trim();
  if (!cleanTextToOneLine) return [];

  const chucks: string[] = [];
  let start = 0;
  while (start < cleanTextToOneLine.length) {
    const end = start + chunkSize;
    const sliceText = cleanTextToOneLine.slice(start, end);
    chucks.push(sliceText);
    if (end >= cleanTextToOneLine.length) break;
    start += chunkSize - overlap;
  }
  return chucks;
}

export { chunkText };
