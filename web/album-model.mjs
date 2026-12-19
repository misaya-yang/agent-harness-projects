// Angles in a shared two-dimensional plane. These are hand-picked lesson
// inputs, not measurements or embeddings from a pretrained encoder.
export const photos = [
  { id: "lake", name: "月湖", word: "湖", text: 0, image: 30,
    alt: "星空和山脊倒映在湖面上", location: "月湖 17 号观景台", message: "看了两次银河，一次在天上，一次在湖里。" },
  { id: "pines", name: "松林", word: "松林", text: 58, image: 52,
    alt: "星光下的松林和亮着暖光的帐篷", location: "北山营地", message: "今晚的灯，留一盏给晚归的星星。" },
  { id: "lighthouse", name: "灯塔", word: "灯塔", text: -55, image: -66,
    alt: "海边灯塔向星空下的海面投出一道光", location: "旧码头", message: "灯塔每转一圈，海面上就多一条回家的路。" },
];

export const summer = { id: "summer", word: "夏夜", text: 41 };
export const phrase = query => query === summer ? query.word : "星空下的" + query.word;
export const originalAngle = (query, photo) => Math.abs(query.text - photo.image);
const radians = angle => angle * Math.PI / 180;
export const cosine = angle => angle === 90 ? 0 : Math.cos(radians(angle));
export const formatScore = score => score.toFixed(2).replace("-0.00", "0.00");

export function rankPhotos(query, selected, angle, length = 1, metric = "cosine") {
  const rows = photos.map(photo => {
    const similarity = cosine(photo === selected ? angle : originalAngle(query, photo));
    const dot = similarity * (photo === selected ? length : 1);
    return { photo, similarity, dot, score: metric === "dot" ? dot : similarity };
  });
  return rows.sort((a, b) => b.score - a.score);
}

export function summerNight(twoPositives = false) {
  // One text-to-image row. For this row we may change the supervision while
  // keeping logits fixed. d(CE)/d(logit_i) = p_i - target_i.
  const unnormalized = photos.map(photo => Math.exp(cosine(originalAngle(summer, photo)) / 0.5));
  const sum = unnormalized.reduce((a, b) => a + b, 0);
  const targets = twoPositives ? [0.5, 0.5, 0] : [1, 0, 0];
  return photos.map((photo, i) => {
    const probability = unnormalized[i] / sum;
    return { photo, probability, target: targets[i], gradient: probability - targets[i] };
  });
}

export function angleAt(x, y) {
  // The text vector points right. Below the baseline snap to the nearer end.
  return Math.round(Math.atan2(Math.max(0, -y), x) * 180 / Math.PI);
}

export function diagram(angle, length) {
  // In this local frame the text lies on +x. Reflect across that axis as
  // needed to display the unsigned angle without altering dot products.
  const unit = 176 / Math.max(1, length);
  const point = radius => [radius * cosine(angle), -radius * Math.sin(radians(angle))];
  const [x, y] = point(length * unit);
  const [arcX, arcY] = point(41);
  const theta = radians(angle / 2);
  const angleLabel = angle < 28 ? [50, 22] : [60 * Math.cos(theta), -60 * Math.sin(theta) + 4];
  const tip = angle >= 10 && angle < 65 ? [x + 31, y - 8] : [x, y - 15];
  return `<path class="album-ring" d="M-${unit} 0a${unit} ${unit} 0 0 1 ${2 * unit} 0"/>
    <path class="album-guide" d="M${x} ${y}V0${x < 0 ? "H0" : ""}"/>
    <path class="album-angle-arc" d="M41 0A41 41 0 0 0 ${arcX} ${arcY}"/>
    <path class="album-text-vector" d="M0 0H${unit}"/>
    <path class="album-text-tip" d="M${unit} 0l-12 -6v12Z"/>
    <text x="${unit + 10}" y="${length > 1 && angle < 24 ? 22 : 6}">文字</text>
    <g transform="rotate(${-angle})" class="album-photo-vector">
      <path d="M0 0H${length * unit}"/>
      <path d="M${length * unit - 4} 0l-14 -6v12Z"/>
    </g>
    <circle cx="0" cy="0" r="4"/><text class="album-math" x="-17" y="20">O</text>
    <text class="album-math" x="${angleLabel[0]}" y="${angleLabel[1]}">${angle}°</text>
    <text class="album-tip-label" x="${tip[0]}" y="${tip[1]}" text-anchor="middle">照片</text>
    <circle class="album-handle" cx="${x}" cy="${y}" r="7"/>`;
}
