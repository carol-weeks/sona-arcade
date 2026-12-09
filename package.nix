# SPDX-License-Identifier: GPL-3.0-or-later
{ lib, stdenv, gjs, gtk3, gobject-introspection, wrapGAppsHook3, gst_all_1, at-spi2-core
, gsettings-desktop-schemas, python3, espeak-ng, procps, makeWrapper }:

stdenv.mkDerivation {
  pname = "sona-arcade-quest";
  version = "1.1.0";
  src = lib.cleanSource ./.;

  nativeBuildInputs = [ wrapGAppsHook3 gobject-introspection makeWrapper ];
  buildInputs = [
    gjs gtk3 at-spi2-core gsettings-desktop-schemas
    gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good
  ];

  dontBuild = true;
  installPhase = ''
    runHook preInstall
    d=$out/share/sona-arcade-quest
    mkdir -p $d/www $d/linux $out/bin
    cp www/games.js www/sounds.js www/draw.js $d/www/
    cp linux/main.js linux/speak_helper.py linux/app_voices.py $d/linux/
    cat > $out/bin/sona-arcade-quest <<SH
    #!${stdenv.shell}
    exec ${gjs}/bin/gjs $d/linux/main.js "\$@"
    SH
    chmod +x $out/bin/sona-arcade-quest
    install -Dm644 data/org.sona.ArcadeQuest.desktop $out/share/applications/org.sona.ArcadeQuest.desktop
    install -Dm644 data/org.sona.ArcadeQuest.svg $out/share/icons/hicolor/scalable/apps/org.sona.ArcadeQuest.svg
    runHook postInstall
  '';
  preFixup = ''
    gappsWrapperArgs+=(--prefix PATH : ${lib.makeBinPath [ python3 espeak-ng procps ]})
  '';

  meta = {
    description = "Four original arcade games for blind and sighted players";
    license = lib.licenses.gpl3Plus;
    mainProgram = "sona-arcade-quest";
    platforms = lib.platforms.linux;
  };
}
