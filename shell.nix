{ pkgs ? import <nixpkgs> { } }:
pkgs.mkShell {
  packages = [ pkgs.gjs pkgs.gtk3 pkgs.gobject-introspection pkgs.nodejs pkgs.python3 pkgs.espeak-ng
    pkgs.gst_all_1.gstreamer pkgs.gst_all_1.gst-plugins-base pkgs.gst_all_1.gst-plugins-good ];
}
