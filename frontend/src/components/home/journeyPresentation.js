// Presentation only. The server owns ordering, completion and access.
export function nextJourneyNode(nodes = []) {
  return nodes.find((node) => node.unlocked === true && node.passed === false) ?? null;
}

export const lessonLabels = {
  1: "Trắc nghiệm", 2: "Điền từ", 3: "Ghép cặp", 4: "Điền đoạn văn", 5: "Đọc hiểu: đúng, sai, không đề cập",
};
