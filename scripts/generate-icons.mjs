// Erzeugt alle App-Icons aus einer SVG-Vorlage:
// Rezeptkarte + schreibende Feder im "Warm & Freundlich"-Design.
// Aufruf: node scripts/generate-icons.mjs
import { Resvg } from "@resvg/resvg-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "assets", "images");
mkdirSync(outDir, { recursive: true });

// Zentrum des Motivs (Rezeptkarte + Feder), 102er-Raster:
// Karte im unteren Mittelbereich, Feder schräg von oben rechts.
function motif({ paper, paperStroke, line, lineStrong, quill, quillDark, ink }) {
  return `
  <!-- Rezeptkarte -->
  <rect x="248" y="316" width="560" height="470" rx="44"
        fill="${paper}" stroke="${paperStroke}" stroke-width="16"/>
  <!-- Kopfzeile der Karte (Titel) -->
  <rect x="320" y="392" width="300" height="34" rx="17" fill="${lineStrong}"/>
  <!-- Textzeilen, letzte Zeile endet im Federstrich -->
  <rect x="320" y="472" width="416" height="24" rx="12" fill="${line}"/>
  <rect x="320" y="532" width="416" height="24" rx="12" fill="${line}"/>
  <rect x="320" y="592" width="270" height="24" rx="12" fill="${line}"/>
  <rect x="606" y="592" width="130" height="24" rx="12" fill="${ink}"/>
  <!-- Loch in der Karte (Kochbuch-Ring) -->
  <circle cx="528" cy="340" r="16" fill="${paperStroke}"/>

  <!-- Feder: Kiel von unten links nach oben rechts -->
  <g>
    <!-- Federkiel (Fahne) -->
    <path d="M 588 660
             C 640 640 740 560 810 420
             C 850 340 862 268 836 252
             C 800 230 720 280 660 360
             C 610 428 578 540 572 640
             Z"
          fill="${quill}"/>
    <!-- Federstrich (Spalte) -->
    <path d="M 588 660 C 640 570 700 450 760 340 C 790 285 820 255 836 252"
          fill="none" stroke="${quillDark}" stroke-width="14" stroke-linecap="round"/>
    <!-- Kiel/Dorn bis zur Spitze -->
    <path d="M 588 660 L 556 692" fill="none" stroke="${quillDark}" stroke-width="16" stroke-linecap="round"/>
    <!-- Spitze (Schreibfeder) -->
    <path d="M 556 692 L 540 710 L 566 700 Z" fill="${quillDark}"/>
    <!-- Federäste angedeutet -->
    <path d="M 660 360 C 700 380 740 380 780 350" fill="none" stroke="${quillDark}" stroke-width="8" stroke-linecap="round" opacity="0.55"/>
    <path d="M 636 440 C 680 462 724 460 760 430" fill="none" stroke="${quillDark}" stroke-width="8" stroke-linecap="round" opacity="0.55"/>
  </g>`;
}

function svg1024({ bg, ...colors }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  ${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ""}
  ${motif(colors)}
</svg>`;
}

const design = {
  paper: "#fffdf8",
  paperStroke: "#d9c9a8",
  line: "#e4d9c2",
  lineStrong: "#c9b68d",
  quill: "#2f7d4f",
  quillDark: "#245f3c",
  ink: "#2f7d4f",
};

// Schriften in Weiss für die monochrome Ebene des Adaptive Icons
const mono = {
  paper: "#ffffff",
  paperStroke: "#ffffff",
  line: "#ffffff",
  lineStrong: "#ffffff",
  quill: "#ffffff",
  quillDark: "#ffffff",
  ink: "#ffffff",
};

function render(svg, file, size) {
  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: size } });
  writeFileSync(join(outDir, file), resvg.render().asPng());
  console.log("geschrieben:", file);
}

// 1) Haupt-Icon (iOS + Android-Legacy), volle Fläche creme
render(svg1024({ bg: "#faf5ec", ...design }), "icon.png", 1024);

// 2) Adaptive Icon: Hintergrund creme
render(svg1024({ bg: "#faf5ec", ...design }), "android-icon-background.png", 1024);

// 3) Adaptive Icon: Vordergrund MIT transparentem Hintergrund,
//    Motiv auf die sichere Zone (~66%) verkleinert
render(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
     <g transform="translate(512 512) scale(0.66) translate(-512 -512)">
       ${motif(design)}
     </g>
   </svg>`,
  "android-icon-foreground.png",
  1024
);

// 4) Monochrome Ebene (weiss, transparenter Hintergrund, sichere Zone)
render(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
     <g transform="translate(512 512) scale(0.66) translate(-512 -512)">
       ${motif(mono)}
     </g>
   </svg>`,
  "android-icon-monochrome.png",
  1024
);

console.log("fertig.");
