export class TokenCounter {
  static estimate(text) {
    if (!text) return 0;
    const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const totalChars = text.length;
    const tokens = chineseChars / 1.5 + (totalChars - chineseChars) / 4;
    return Math.ceil(tokens);
  }
}
