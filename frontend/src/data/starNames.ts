/**
 * 名前を表示する星: 2.0 等以上の明るさの星と北極星。
 * 名前は日本で一般的な呼び名をカタカナで書いたもの。広く知られた固有名がない星は「星座名 + バイエル符号」とする。
 * 同じ位置に重なる連星の伴星（ケンタウルス座α星 B、みなみじゅうじ座α星 B）には付けない。
 *
 * bayer は BSC5 の Name 欄（Bayer 符号と星座の略号）。HR 番号の取り違えをテストで検出するために持つ。
 */
export interface StarName {
  hr: number;
  bayer: string;
  name: string;
}

export const STAR_NAMES: StarName[] = [
  { hr: 2491, bayer: "Alp CMa", name: "シリウス" },
  { hr: 2326, bayer: "Alp Car", name: "カノープス" },
  { hr: 5340, bayer: "Alp Boo", name: "アークトゥルス" },
  { hr: 5459, bayer: "Alp1Cen", name: "リギル・ケンタウルス" },
  { hr: 7001, bayer: "Alp Lyr", name: "ベガ" },
  { hr: 1708, bayer: "Alp Aur", name: "カペラ" },
  { hr: 1713, bayer: "Bet Ori", name: "リゲル" },
  { hr: 2943, bayer: "Alp CMi", name: "プロキオン" },
  { hr: 472, bayer: "Alp Eri", name: "アケルナル" },
  { hr: 2061, bayer: "Alp Ori", name: "ベテルギウス" },
  { hr: 5267, bayer: "Bet Cen", name: "ハダル" },
  { hr: 7557, bayer: "Alp Aql", name: "アルタイル" },
  { hr: 1457, bayer: "Alp Tau", name: "アルデバラン" },
  { hr: 6134, bayer: "Alp Sco", name: "アンタレス" },
  { hr: 5056, bayer: "Alp Vir", name: "スピカ" },
  { hr: 2990, bayer: "Bet Gem", name: "ポルックス" },
  { hr: 8728, bayer: "Alp PsA", name: "フォーマルハウト" },
  { hr: 4853, bayer: "Bet Cru", name: "ミモザ" },
  { hr: 7924, bayer: "Alp Cyg", name: "デネブ" },
  { hr: 4730, bayer: "Alp1Cru", name: "アクルックス" },
  { hr: 3982, bayer: "Alp Leo", name: "レグルス" },
  { hr: 2618, bayer: "Eps CMa", name: "アダーラ" },
  { hr: 4763, bayer: "Gam Cru", name: "ガクルックス" },
  { hr: 6527, bayer: "Lam Sco", name: "シャウラ" },
  { hr: 1790, bayer: "Gam Ori", name: "ベラトリックス" },
  { hr: 1791, bayer: "Bet Tau", name: "エルナト" },
  { hr: 3685, bayer: "Bet Car", name: "ミアプラキドゥス" },
  { hr: 1903, bayer: "Eps Ori", name: "アルニラム" },
  { hr: 8425, bayer: "Alp Gru", name: "アルナイル" },
  { hr: 4905, bayer: "Eps UMa", name: "アリオト" },
  { hr: 3207, bayer: "Gam2Vel", name: "ほ座γ星" },
  { hr: 1017, bayer: "Alp Per", name: "ミルファク" },
  { hr: 4301, bayer: "Alp UMa", name: "ドゥーベ" },
  { hr: 2693, bayer: "Del CMa", name: "ウェズン" },
  { hr: 6879, bayer: "Eps Sgr", name: "カウス・アウストラリス" },
  { hr: 3307, bayer: "Eps Car", name: "アヴィオール" },
  { hr: 5191, bayer: "Eta UMa", name: "アルカイド" },
  { hr: 6553, bayer: "The Sco", name: "サルガス" },
  { hr: 2088, bayer: "Bet Aur", name: "メンカリナン" },
  { hr: 6217, bayer: "Alp TrA", name: "アトリア" },
  { hr: 2421, bayer: "Gam Gem", name: "アルヘナ" },
  { hr: 7790, bayer: "Alp Pav", name: "ピーコック" },
  { hr: 3485, bayer: "Del Vel", name: "ほ座δ星" },
  { hr: 2294, bayer: "Bet CMa", name: "ミルザム" },
  { hr: 2891, bayer: "Alp Gem", name: "カストル" },
  { hr: 3748, bayer: "Alp Hya", name: "アルファルド" },
  { hr: 617, bayer: "Alp Ari", name: "ハマル" },
  { hr: 424, bayer: "Alp UMi", name: "ポラリス" },
];
