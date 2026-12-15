import {
  Cartesian2,
  Cartesian3,
  type Color,
  Ellipsoid,
  type Label,
  LabelCollection,
  LabelStyle,
  Math as CesiumMath,
  Matrix3,
  Matrix4,
  PointPrimitiveCollection,
  SceneTransforms,
  Transforms,
  VerticalOrigin,
  type Viewer,
} from "cesium";
import catalog from "../data/bright-stars.json";
import { STAR_NAMES } from "../data/starNames";

/**
 * 明るい星（Yale 輝星星表 BSC5 の V ≤ 3.0 等、173 個）を慣性系 (ICRF) の方向に点で描き、
 * 2.0 等より明るい星と北極星には名前を添える（src/data/starNames.ts）。
 * Cesium 同梱の星空（SkyBox）の上に重ねる。
 *
 * 星は無限遠にあるとみなし、毎フレーム「カメラの位置 + ICRF→地球固定系の回転」で並べ直す。
 * これで視差が生じず、地球の向こう側の星は地球に隠れる。
 *
 * 名前は、画面上で重なるときは明るい星を優先し、暗い星の名前を隠す（declutterLabels）。
 */

export interface BrightStar {
  hr: number;
  name: string;
  raDeg: number;
  decDeg: number;
  vmag: number;
}

export const BRIGHT_STARS: BrightStar[] = catalog.stars;
export const STAR_SOURCE: string = catalog.source;

/** カメラから星までの距離 [m]。Cesium の既定の遠方クリップ面（5e8 m）より内側に置く。 */
const STAR_DISTANCE_M = 1.0e8;

/** 赤経・赤緯 [deg] → ICRF の単位ベクトル */
export function icrfDirection(raDeg: number, decDeg: number): Cartesian3 {
  const ra = CesiumMath.toRadians(raDeg);
  const dec = CesiumMath.toRadians(decDeg);
  return new Cartesian3(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec));
}

/** 等級 → 点の大きさ [px]。-1.5 等（シリウス）で約 8 px、3 等で 3 px。 */
export function starPixelSize(vmag: number): number {
  return 3 + Math.max(0, 3 - vmag) * 1.1;
}

/** 画面上の矩形 [px] */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function overlaps(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/**
 * 重なる名前を間引く。候補は優先順（明るい順）に並べておき、先に置いた名前と重なるものを隠す。
 * box が undefined の候補（画面外・地球の裏）は表示しない。戻り値は各候補を表示するかどうか。
 */
export function declutterLabels(boxes: (Box | undefined)[]): boolean[] {
  const placed: Box[] = [];
  return boxes.map((box) => {
    if (!box || placed.some((p) => overlaps(p, box))) return false;
    placed.push(box);
    return true;
  });
}

/** カメラ位置 camera から方向 direction（単位ベクトル）を見たとき、地球（球で近似）に遮られるか */
export function hiddenByEarth(camera: Cartesian3, direction: Cartesian3, radius: number): boolean {
  const b = Cartesian3.dot(camera, direction);
  const c = Cartesian3.magnitudeSquared(camera) - radius * radius;
  return c > 0 && b < 0 && b * b - c > 0;
}

export interface StarField {
  /** 星と名前の表示。名前は星を表示しているときだけ出す。 */
  setShow(stars: boolean, names: boolean): void;
  destroy(): void;
}

export interface StarStyle {
  point: Color;
  labelText: Color;
  labelOutline: Color;
  font: string;
}

export function addStarField(viewer: Viewer, style: StarStyle): StarField {
  const points = new PointPrimitiveCollection();
  const labels = new LabelCollection();
  const byHr = new Map(BRIGHT_STARS.map((s) => [s.hr, s]));
  const positionOf = (star: BrightStar) =>
    Cartesian3.multiplyByScalar(
      icrfDirection(star.raDeg, star.decDeg),
      STAR_DISTANCE_M,
      new Cartesian3(),
    );

  for (const star of BRIGHT_STARS) {
    points.add({
      position: positionOf(star),
      pixelSize: starPixelSize(star.vmag),
      color: style.point,
      id: `star/HR${star.hr}`,
    });
  }
  // 名前は明るい順に並べ、重なったときに明るい星を優先する
  const named = STAR_NAMES.flatMap(({ hr, name }) => {
    const star = byHr.get(hr);
    return star ? [{ star, name }] : [];
  }).sort((a, b) => a.star.vmag - b.star.vmag);
  const measure = document.createElement("canvas").getContext("2d");
  if (measure) measure.font = style.font;
  const fontPx = Number.parseFloat(/(\d+(?:\.\d+)?)px/.exec(style.font)?.[1] ?? "16");
  const nameLabels: { label: Label; direction: Cartesian3; offsetX: number; width: number }[] = [];
  for (const { star, name } of named) {
    const offsetX = starPixelSize(star.vmag) / 2 + 6;
    const label = labels.add({
      position: positionOf(star),
      text: name,
      font: style.font,
      fillColor: style.labelText,
      outlineColor: style.labelOutline,
      outlineWidth: 4,
      style: LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: VerticalOrigin.CENTER,
      pixelOffset: new Cartesian2(offsetX, 0),
      id: `star-name/HR${star.hr}`,
    });
    const width = (measure?.measureText(name).width ?? name.length * fontPx) + 8; // 縁取りの分
    nameLabels.push({
      label,
      direction: icrfDirection(star.raDeg, star.decDeg),
      offsetX,
      width,
    });
  }
  viewer.scene.primitives.add(points);
  viewer.scene.primitives.add(labels);

  const rotation = new Matrix3();
  const worldDirection = new Cartesian3();
  const worldPosition = new Cartesian3();
  const windowPosition = new Cartesian2();
  const earthRadius = Ellipsoid.WGS84.minimumRadius;
  const labelHeight = fontPx * 1.5;
  const removeListener = viewer.scene.preRender.addEventListener((scene, time) => {
    if (!points.show) return;
    const icrfToFixed = Transforms.computeIcrfToFixedMatrix(time, rotation);
    if (!icrfToFixed) return; // ICRF の変換データが未読込の時刻では描かない
    points.modelMatrix = Matrix4.fromRotationTranslation(
      icrfToFixed,
      scene.camera.positionWC,
      points.modelMatrix,
    );
    labels.modelMatrix = points.modelMatrix;
    if (!labels.show) return;

    const camera = scene.camera.positionWC;
    const boxes = nameLabels.map(({ direction, offsetX, width }) => {
      Matrix3.multiplyByVector(icrfToFixed, direction, worldDirection);
      if (hiddenByEarth(camera, worldDirection, earthRadius)) return undefined;
      Cartesian3.add(
        camera,
        Cartesian3.multiplyByScalar(worldDirection, STAR_DISTANCE_M, worldPosition),
        worldPosition,
      );
      const p = SceneTransforms.worldToWindowCoordinates(scene, worldPosition, windowPosition);
      if (!p) return undefined;
      const left = p.x + offsetX;
      return { left, right: left + width, top: p.y - labelHeight / 2, bottom: p.y + labelHeight / 2 };
    });
    declutterLabels(boxes).forEach((show, i) => {
      nameLabels[i].label.show = show;
    });
  });

  return {
    setShow(stars, names) {
      points.show = stars;
      labels.show = stars && names;
    },
    destroy() {
      removeListener();
      viewer.scene.primitives.remove(points);
      viewer.scene.primitives.remove(labels);
    },
  };
}
