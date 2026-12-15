import {
  Cartesian2,
  ClockStep,
  type Color,
  ColorMaterialProperty,
  ConstantProperty,
  CzmlDataSource,
  EllipsoidTerrainProvider,
  type Entity,
  ImageryLayer,
  LabelStyle,
  Matrix3,
  Matrix4,
  type Scene,
  SceneMode,
  TileMapServiceImageryProvider,
  TimeInterval,
  Transforms,
  Viewer,
  buildModuleUrl,
} from "cesium";

/**
 * Cesium ion を使わない Viewer を作る（ADR-0006）。
 * - 背景: CesiumJS 同梱の Natural Earth II（パブリックドメイン）をローカル配信
 * - 地形: 楕円体（WGS84）
 * - ジオコーダ・ベースレイヤ選択（ion 依存）は無効
 * - アニメーション・タイムラインなどの標準ウィジェットは無効（操作は App 側の時刻操作バー）
 */
export function createViewer(container: HTMLElement): Viewer {
  const viewer = new Viewer(container, {
    baseLayer: ImageryLayer.fromProviderAsync(
      TileMapServiceImageryProvider.fromUrl(buildModuleUrl("Assets/Textures/NaturalEarthII")),
    ),
    terrainProvider: new EllipsoidTerrainProvider(),
    baseLayerPicker: false,
    geocoder: false,
    // 記号だけのボタンや小さい文字を含む標準ウィジェットは使わず、操作は画面側に置く
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
    animation: false,
    timeline: false,
    // 高解像度ディスプレイでも文字（衛星・星の名前）がにじまないよう、端末の解像度で描く
    useBrowserRecommendedResolution: false,
  });
  viewer.scene.globe.enableLighting = false;
  return viewer;
}

/** CZML を読み込み、時計を CZML の範囲に合わせる。慣性系 (ICRF) 変換用データも事前に読み込む。 */
export async function loadCzml(viewer: Viewer, url: string): Promise<CzmlDataSource> {
  viewer.dataSources.removeAll(true);
  const source = await CzmlDataSource.load(url);
  await viewer.dataSources.add(source);

  const clock = viewer.clock;
  clock.startTime = source.clock.startTime.clone();
  clock.stopTime = source.clock.stopTime.clone();
  clock.currentTime = source.clock.currentTime.clone();
  clock.multiplier = source.clock.multiplier;
  clock.clockStep = ClockStep.SYSTEM_CLOCK_MULTIPLIER;
  clock.clockRange = source.clock.clockRange;

  // CZML の INERTIAL (ICRF) 位置を表示するには、ICRF <-> 地球固定系の変換データが必要。
  // 読み込まれていない時刻では Cesium は近似変換 (TEME) にフォールバックする。
  await Transforms.preloadIcrfFixed(
    new TimeInterval({ start: clock.startTime, stop: clock.stopTime }),
  );
  return source;
}

export function entitiesById(source: CzmlDataSource): Map<string, Entity> {
  return new Map(source.entities.values.map((e) => [e.id, e]));
}

/**
 * カメラを慣性系 (ICRF) に固定する。地球が自転して見え、軌道面が空間に固定されて見える。
 * Cesium Sandcastle "Camera" サンプルの ICRF 表示と同じ方法。
 */
export function inertialCameraListener(viewer: Viewer): (scene: Scene) => void {
  return (scene) => {
    if (scene.mode !== SceneMode.SCENE3D) return;
    const icrfToFixed = Transforms.computeIcrfToFixedMatrix(viewer.clock.currentTime);
    if (!icrfToFixed) return;
    const camera = viewer.camera;
    const offset = camera.position.clone();
    const transform = Matrix4.fromRotationTranslation(icrfToFixed as Matrix3);
    camera.lookAtTransform(transform, offset);
  };
}

/**
 * 衛星の色と文字を CSS 変数（src/theme.css）から解決して上書きする。
 * CZML の色は GMAT 出力の確認用の既定値で、画面ではトークンの色を使う。
 */
export function applyCanvasStyle(
  entities: Map<string, Entity>,
  satellites: { key: string; colorToken: string }[],
  resolve: (token: string) => Color,
): void {
  const labelText = resolve("--color-canvas-label-text");
  const labelOutline = resolve("--color-canvas-label-outline");
  for (const [index, { key, colorToken }] of satellites.entries()) {
    const color = resolve(colorToken);
    const marker = entities.get(key);
    if (marker?.point) {
      marker.point.color = new ConstantProperty(color);
      marker.point.pixelSize = new ConstantProperty(12);
      marker.point.outlineColor = new ConstantProperty(labelOutline);
    }
    if (marker?.label) {
      marker.label.font = new ConstantProperty(`700 16px ${LABEL_FONT}`);
      marker.label.fillColor = new ConstantProperty(labelText);
      marker.label.outlineColor = new ConstantProperty(labelOutline);
      marker.label.outlineWidth = new ConstantProperty(4);
      marker.label.style = new ConstantProperty(LabelStyle.FILL_AND_OUTLINE);
      // 同じ位置に並んでも重ならないよう、2 機目以降は点の下に置く
      marker.label.pixelOffset = new ConstantProperty(new Cartesian2(16, index % 2 === 0 ? -16 : 16));
    }
    const orbit = entities.get(`${key}/orbit-inertial`);
    if (orbit?.path) orbit.path.material = new ColorMaterialProperty(color);
    const track = entities.get(`${key}/ground-track`);
    if (track?.polyline) track.polyline.material = new ColorMaterialProperty(color.withAlpha(0.6));
  }
}

const LABEL_FONT = '"Noto Sans JP", sans-serif';
