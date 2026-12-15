// CesiumJS は実行時に window.CESIUM_BASE_URL から Workers/Assets を読み込む。
// cesium を import する前に設定する必要があるため、main.tsx の最初で import する。
(window as unknown as { CESIUM_BASE_URL: string }).CESIUM_BASE_URL = CESIUM_BASE_URL;
