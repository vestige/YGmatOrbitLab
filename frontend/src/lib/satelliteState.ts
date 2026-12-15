import {
  Cartesian3,
  Cartographic,
  Ellipsoid,
  type Entity,
  type JulianDate,
  Math as CesiumMath,
  ReferenceFrame,
} from "cesium";

/**
 * 表示用の衛星状態。
 *
 * - 緯度・経度・高度は、CZML の FIXED 位置（= GMAT EarthFixed）を
 *   Cesium が WGS84 楕円体で測地座標に変換した値。
 * - 慣性系の速さは、GMAT の ICRF 速度ベクトルの大きさ（CZML の custom property）。
 */
export interface SatelliteState {
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number;
  inertialSpeedKmPerS: number | undefined;
  positionFixedM: Cartesian3;
}

export function satelliteStateAt(entity: Entity, time: JulianDate): SatelliteState | undefined {
  const position = entity.position?.getValueInReferenceFrame(time, ReferenceFrame.FIXED);
  if (!position) return undefined;
  const carto = Cartographic.fromCartesian(position, Ellipsoid.WGS84);
  if (!carto) return undefined;
  const speed = entity.properties?.inertialSpeedKmPerS?.getValue(time) as number | undefined;
  return {
    latitudeDeg: CesiumMath.toDegrees(carto.latitude),
    longitudeDeg: CesiumMath.toDegrees(carto.longitude),
    altitudeKm: carto.height / 1000,
    inertialSpeedKmPerS: speed,
    positionFixedM: position,
  };
}

/** 2 つの FIXED 位置の距離 [km] */
export function distanceKm(a: Cartesian3, b: Cartesian3): number {
  return Cartesian3.distance(a, b) / 1000;
}
