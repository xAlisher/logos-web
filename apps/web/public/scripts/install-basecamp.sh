#!/bin/sh
# Install or update Logos Basecamp on Linux, per
# docs/basecamp/install-logos-basecamp.md ("Install from a prebuilt release"):
#
#   wget -qO- https://raw.githubusercontent.com/logos-co/logos-docs/main/resources/scripts/install-basecamp.sh | sh
#
# Downloads the latest release's AppImage for this machine (x86_64 or aarch64),
# checks it against the release's SHA256SUMS.txt and installs it for the
# current user, without sudo. DATA is $XDG_DATA_HOME, or ~/.local/share:
#   ~/Applications/logos-basecamp-<arch>.AppImage       the app
#   DATA/applications/logos-basecamp.desktop             its menu entry
#   DATA/icons/hicolor/<size>/apps/logos-basecamp.png    its menu icon
# Run it again to update: the file names stay the same, so the menu entry keeps
# working. It then starts Basecamp; pass --no-launch (`| sh -s -- --no-launch`)
# or set BASECAMP_NO_LAUNCH=1 to skip that.
set -eu

RELEASE_URL=https://github.com/logos-co/logos-basecamp/releases/latest/download
SCRIPT_URL=https://raw.githubusercontent.com/logos-co/logos-docs/main/resources/scripts/install-basecamp.sh
DOCS_URL=https://docs.logos.co/basecamp/install-logos-basecamp

die() {
  echo "$*" >&2
  exit 1
}

usage() {
  echo "Usage: install-basecamp.sh [--no-launch]"
  echo "Installs or updates Logos Basecamp in ~/Applications, adds it to the"
  echo "applications menu, then starts it."
  echo "  --no-launch  do not start Basecamp (same as BASECAMP_NO_LAUNCH=1)"
  echo "From a pipe: wget -qO- $SCRIPT_URL | sh -s -- --no-launch"
}

# Fail before downloading anything when the AppImage could not run here. The
# messages and package names are the install guide's.
check_requirements() {
  glibc=$(getconf GNU_LIBC_VERSION 2>/dev/null || true) # "glibc 2.39"
  version=${glibc#glibc }
  major=${version%%.*}
  minor=${version#*.}
  minor=${minor%%.*}
  case "$major.$minor" in
    [0-9]*.[0-9]*) ;;
    *) major=0 minor=0 ;;
  esac
  if [ "$major" -lt 2 ] || { [ "$major" -eq 2 ] && [ "$minor" -lt 39 ]; }; then
    die "Basecamp needs glibc 2.39 or later, as in Ubuntu 24.04 or later, and this system has ${glibc:-no glibc}. Upgrade to a supported distribution to run Basecamp."
  fi

  missing=
  command -v fusermount3 >/dev/null 2>&1 || missing=" fusermount3"
  # ldconfig is in /sbin, which is not on every user's PATH. Where there is no
  # library cache to read (NixOS, for one), skip the check rather than guess.
  ldconfig=$(command -v ldconfig 2>/dev/null || echo /sbin/ldconfig)
  libs=$("$ldconfig" -p 2>/dev/null || true)
  if [ -n "$libs" ]; then
    for lib in libEGL.so.1 libGLX.so.0 libOpenGL.so.0 libvulkan.so.1 \
      libX11-xcb.so.1 libfontconfig.so.1 libharfbuzz.so.0; do
      case "$libs" in
        *"$lib ("*) ;;
        *) missing="$missing $lib" ;;
      esac
    done
  fi
  if [ -n "$missing" ]; then
    die "Basecamp mounts itself with FUSE 3 and uses the graphics and font libraries of your system. Missing here:$missing
A desktop install of Ubuntu 24.04 already has them. On a minimal install, such as WSL or a server image, install them first:
  sudo apt-get install -y fuse3 libegl1 libglx0 libopengl0 libvulkan1 libx11-xcb1 libfontconfig1 libharfbuzz0b"
  fi

  # Ubuntu ships wget and not curl; Arch ships curl and not wget.
  if command -v curl >/dev/null 2>&1; then
    getter=curl
    pipe_cmd="curl -fsSL $SCRIPT_URL | sh"
  elif command -v wget >/dev/null 2>&1; then
    getter=wget
    pipe_cmd="wget -qO- $SCRIPT_URL | sh"
  else
    die "Install curl or wget, then run this again."
  fi
}

# Basecamp keeps one instance per user: a second start only brings the running
# one forward, so an update would not take effect. Ask; never stop it here.
check_not_running() {
  command -v pgrep >/dev/null 2>&1 || return 0
  if pgrep -u "$(id -u)" -f '/LogosBasecamp( |$)' >/dev/null 2>&1; then
    die "Basecamp is running. Quit Basecamp first, then run this again."
  fi
}

# fetch URL FILE [progress]
fetch() {
  if [ "$getter" = curl ]; then
    if [ "${3:-}" = progress ]; then
      curl -fL --progress-bar -o "$2" "$1"
    else
      curl -fsSL -o "$2" "$1"
    fi
  else
    if [ "${3:-}" = progress ]; then
      wget -q --show-progress -O "$2" "$1"
    else
      wget -q -O "$2" "$1"
    fi
  fi
}

sha256() {
  sha256sum "$1" | cut -d ' ' -f 1
}

# put SOURCE TARGET MODE: install SOURCE as TARGET, unless TARGET already holds
# the same bytes, so a rerun leaves an unchanged file and its mtime alone. Sets
# changed=1 when it wrote. Copies beside TARGET, then renames over it, so
# nothing ever sees a half-written file.
put() {
  changed=0
  if [ -f "$2" ] && cmp -s "$1" "$2"; then
    return 0
  fi
  mkdir -p "$(dirname "$2")"
  partial=$2.part
  cp "$1" "$partial"
  chmod "$3" "$partial"
  mv -f "$partial" "$2"
  partial=
  changed=1
}

main() {
  launch=1
  case "${BASECAMP_NO_LAUNCH:-}" in
    '' | 0 | false | no | off) ;;
    *) launch=0 ;;
  esac
  for arg in "$@"; do
    case "$arg" in
      --no-launch) launch=0 ;;
      -h | --help)
        usage
        exit 0
        ;;
      *) die "Unknown option: $arg (see --help)" ;;
    esac
  done

  os=$(uname -s)
  arch=$(uname -m)
  case "$os-$arch" in
    Linux-x86_64 | Linux-aarch64) ;;
    *) die "This script installs Basecamp on Linux x86_64 and aarch64 only, not on $os $arch. For other systems, see $DOCS_URL" ;;
  esac
  [ "$(id -u)" != 0 ] || die "Run this as yourself, without sudo: Basecamp installs into your home folder."

  check_requirements
  check_not_running

  data=${XDG_DATA_HOME:-}
  case "$data" in
    /*) ;;
    *) data=$HOME/.local/share ;; # relative values are invalid, per the XDG spec
  esac
  appdir=$HOME/Applications
  asset=logos-basecamp-$arch.AppImage
  app=$appdir/$asset
  desktop=$data/applications/logos-basecamp.desktop
  icons=$data/icons/hicolor

  tmp=$(mktemp -d)
  partial=
  trap 'rm -rf "$tmp"; [ -z "$partial" ] || rm -f "$partial"' EXIT
  trap 'exit 1' HUP INT PIPE TERM

  echo "Checking the latest Logos Basecamp release ..."
  fetch "$RELEASE_URL/SHA256SUMS.txt" "$tmp/SHA256SUMS.txt" ||
    die "Could not download $RELEASE_URL/SHA256SUMS.txt"
  want=$(awk -v f="$asset" '$2 == f || $2 == "*" f { print $1; exit }' "$tmp/SHA256SUMS.txt")
  [ -n "$want" ] || die "SHA256SUMS.txt in the latest release lists no $asset. See $DOCS_URL"

  if [ -f "$app" ] && [ "$(sha256 "$app")" = "$want" ]; then
    echo "$app is already the latest release."
  else
    echo "Downloading $asset ..."
    fetch "$RELEASE_URL/$asset" "$tmp/$asset" progress ||
      die "Could not download $RELEASE_URL/$asset"
    got=$(sha256 "$tmp/$asset")
    [ "$got" = "$want" ] ||
      die "Checksum mismatch for $asset: SHA256SUMS.txt lists $want, the download is $got. Nothing was installed. Run this again, and if it fails again, see $DOCS_URL"
    echo "Checksum matches SHA256SUMS.txt."
    put "$tmp/$asset" "$app" 0755
  fi

  # Byte for byte the entry that Basecamp itself writes on every launch
  # (logos-basecamp app/links/SchemeRegistrar.cpp), so Basecamp finds nothing
  # to change. Its Exec is $APPIMAGE, which the AppImage runtime sets to the
  # file's real path: hence pwd -P.
  exec_path=$(cd "$appdir" && pwd -P)/$asset
  printf '%s\n' \
    '[Desktop Entry]' \
    'Type=Application' \
    'Name=Logos Basecamp' \
    "Exec=\"$exec_path\" --uri=%u" \
    'Icon=logos-basecamp' \
    'Terminal=false' \
    'Categories=Utility;' \
    'MimeType=x-scheme-handler/basecamp;' >"$tmp/logos-basecamp.desktop"
  put "$tmp/logos-basecamp.desktop" "$desktop" 0644
  if [ "$changed" = 1 ] && command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$data/applications" >/dev/null 2>&1 || true
  fi

  # Basecamp installs no icon, so take the one inside the AppImage.
  # --appimage-extract runs only the AppImage's runtime, not Basecamp.
  icon_files=
  icon_changed=0
  (cd "$tmp" && "$app" --appimage-extract 'usr/share/icons/hicolor/*') \
    </dev/null >/dev/null 2>&1 || true
  for icon in "$tmp"/squashfs-root/usr/share/icons/hicolor/*/apps/logos-basecamp.*; do
    [ -f "$icon" ] || continue
    target=$icons/${icon#"$tmp"/squashfs-root/usr/share/icons/hicolor/}
    put "$icon" "$target" 0644
    [ "$changed" = 0 ] || icon_changed=1
    icon_files="$icon_files $target"
  done
  [ -n "$icon_files" ] ||
    echo "Could not find the Basecamp icon in the AppImage, so the menu shows a generic icon."
  if [ "$icon_changed" = 1 ]; then
    # A newer mtime on the theme folder makes GTK rescan it. Refresh an icon
    # cache only where one exists already: a new one would go stale, and hide
    # icons that other apps add later without refreshing it.
    touch "$icons"
    if [ -f "$icons/icon-theme.cache" ] && command -v gtk-update-icon-cache >/dev/null 2>&1; then
      gtk-update-icon-cache -q -t -f "$icons" >/dev/null 2>&1 || true
    fi
  fi

  echo
  echo "Logos Basecamp is installed in $app"
  if [ "$launch" = 1 ] && [ -z "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
    echo "No graphical session here, so Basecamp was not started."
    launch=0
  fi
  if [ "$launch" = 1 ]; then
    setsid -f "$app" </dev/null >/dev/null 2>&1
    echo "Basecamp is starting."
  fi
  echo "Next time, open Logos Basecamp from your applications menu."
  echo
  echo "To update, run the same command again:"
  echo "  $pipe_cmd"
  echo "To uninstall, quit Basecamp and remove these files. Your profile in $data/Logos stays:"
  echo "  rm $app $desktop$icon_files"
}

main "$@"
