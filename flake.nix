{
  description = "skilldust development shell";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { nixpkgs, ... }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAll = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in {
      devShells = forAll (pkgs: {
        default = pkgs.mkShell {
          # Bun for development, Node to run the built package. nixpkgs no longer ships
          # Node 20, so the Node 20 check in phase 4 uses an older nixpkgs.
          packages = [ pkgs.bun pkgs.nodejs ];
        };
      });
    };
}
