# GMAT Console (Linux x86_64) runtime image for YGmatOrbitLab.
#
# - GMAT は NASA が配布する公式 Ubuntu ビルド (Apache-2.0) をそのまま展開する。
# - 配布物はビルド時に `tools/fetch-gmat.sh` で取得した .cache/gmat/ のファイルを使い、
#   SHA-256 を検証してから展開する（イメージは再配布しない前提。docs/setup.md 参照）。
# - Apple Silicon では Docker Desktop の x86_64 エミュレーションで動作する。

FROM ubuntu:24.04

ARG GMAT_VERSION=R2026a
ARG GMAT_TARBALL=gmat-ubuntu-x64-R2026a.tar.gz
ARG GMAT_SHA256=fe124b4a606b2e3b704a6fbb1c37b87598d5df0d18cb661c304b5f60074a7754

RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
       ca-certificates libgomp1 libgfortran5 libstdc++6 libxml2 \
    && rm -rf /var/lib/apt/lists/*

COPY --from=gmatdist ${GMAT_TARBALL} /tmp/${GMAT_TARBALL}
RUN echo "${GMAT_SHA256}  /tmp/${GMAT_TARBALL}" | sha256sum -c - \
    && mkdir -p /opt \
    && tar -xzf /tmp/${GMAT_TARBALL} -C /opt \
    && rm /tmp/${GMAT_TARBALL} \
    && rm -rf /opt/GMAT/${GMAT_VERSION}/doc

ENV GMAT_HOME=/opt/GMAT/${GMAT_VERSION}
WORKDIR /opt/GMAT/${GMAT_VERSION}/bin

# コンテナ用 startup file を公式ファイルから派生させる（公式ファイル自体は変更しない）。
#  - 出力先 OUTPUT_PATH をボリューム /work/output/ に変更
#  - コンテナに存在しない Python / MATLAB / GUI(OpenFrames) 連携プラグインを無効化
RUN sed -e 's|^OUTPUT_PATH .*|OUTPUT_PATH              = /work/output/|' \
        -e 's|^\(PLUGIN *= *\.\./plugins/lib\(PythonInterface_py[0-9]*\|MatlabInterface\|OpenFramesInterface\|OVtoOFI\)\)$|# disabled in container: \1|' \
        gmat_startup_file.txt > gmat_startup_file.container.txt \
    && mkdir -p /work/output /work/scripts

# GMAT は bin/ をカレントにして起動する必要がある（startup file の相対パス解決のため）。
ENTRYPOINT ["./GmatConsole", "--startup_file", "gmat_startup_file.container.txt"]
CMD ["--version"]
