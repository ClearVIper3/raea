# What a job on a workspace's own server runs in (jobs.py): raea's libraries, Mesa's Intel and CPU Vulkan drivers, FFmpeg,
# and an agent's own fonts (agent/Dockerfile), so what an agent looks at is what renders. raea itself is mounted, so a new
# main build needs no new image. Intel's video engines decode takes and encode cuts (RAEA_VIDEO_DEVICE,
# engine/io/media/src/ffmpeg/intel.rs): their driver is in Debian's non-free.
FROM debian:trixie-slim
RUN sed -i 's/^Components: main$/Components: main non-free/' /etc/apt/sources.list.d/debian.sources \
    && apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
       ca-certificates python3 libasound2t64 libfontconfig1 libvulkan1 mesa-vulkan-drivers vulkan-tools ffmpeg \
       intel-media-va-driver-non-free libmfx-gen1.2 \
       fonts-noto-color-emoji fonts-dejavu-core fonts-inter fonts-roboto fonts-open-sans fonts-lato fonts-montserrat \
       fonts-noto-core fonts-bebas-neue fonts-urw-base35 fonts-liberation2 \
       libxext6 libx11-6 libgl1 libegl1 libxi6 libxfixes3 libxrender1 libxkbcommon0 > /dev/null \
    && rm -rf /var/lib/apt/lists/*
