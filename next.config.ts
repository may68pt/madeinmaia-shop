import type { NextConfig } from "next";

// Private project pages: reachable by link/QR, but never indexed, archived or used by search engines and AI crawlers.
// They are deliberately NOT listed in robots.txt (that file is public and would reveal the addresses).
const PRIVATE_PROJECTS = [
  "soundstudio", "maker", "everydaylife-app", "everyday", "petz", "badsamaritan", "outrunning-portugal", "rota-do-sol",
  "oracle", "magic-8-ball", "magic-8-ball-classic", "coin-flip", "chakras", "snake", "snake-nokia-5510",
  "studio", "catalogo", "mimbo-the-good-stuff-machine", "charm-bar-selector",
].join("|");
const NO_INDEX = { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet, noimageindex, noai, noimageai" };

const nextConfig: NextConfig = {
  // Uploaded designs are served from their pre-crunched WebP copies (lib/image-loader.ts),
  // so the server no longer resizes images on each request.
  images: { loader: "custom", loaderFile: "./lib/image-loader.ts" },
  async redirects(){return [
    {source:"/produto/:slug",destination:"/designs/:slug",permanent:true},
    {source:"/colecao/:tag",destination:"/collections/:tag",permanent:true},
    {source:"/colecoes",destination:"/collections",permanent:true},
    {source:"/rota-do-sol",destination:"/outrunning-portugal",permanent:true},
  ]},
  async rewrites(){return {
    beforeFiles:[
      {source:"/chakras",destination:"/chakras/index.html"},
      {source:"/snake",destination:"/snake-nokia-5510/index.html"},
      {source:"/snake-nokia-5510",destination:"/snake-nokia-5510/index.html"},
      {source:"/oracle",destination:"/oracle/index.html"},
      {source:"/oracle/magic-8-ball-machine",destination:"/oracle/results-may-vary/index.html"},
      {source:"/oracle/:edition(no-signal-from-fate|results-may-vary|ask-again-later|fate-is-calling|the-future-is-classified|the-bones-have-spoken|the-goose-knows)",destination:"/oracle/:edition/index.html"},
      // Standalone "Ask the 8" magic 8-ball page (static file in public/magic-8-ball/)
      {source:"/magic-8-ball",destination:"/magic-8-ball/index.html"},
      {source:"/magic-8-ball-classic",destination:"/magic-8-ball-classic/index.html"},
      // Standalone "Flip It" coin toss page (static file in public/coin-flip/)
      {source:"/coin-flip",destination:"/coin-flip/index.html"},
      // "Outrunning Portugal — Rota do Sol" arcade road-trip game (static files in public/outrunning-portugal/)
      {source:"/outrunning-portugal",destination:"/outrunning-portugal/index.html"},
      // "FÆLIX" bio-tech virtual pet (static files in public/petz/)
      {source:"/petz",destination:"/petz/index.html"},
      // "Bad Samaritan: O Pulso do Porto" 16-bit platformer (static files in public/badsamaritan/)
      {source:"/badsamaritan",destination:"/badsamaritan/index.html"},
      // its service worker (offline play + install); served from the site root so its scope can be /badsamaritan
      {source:"/badsamaritan-sw.js",destination:"/badsamaritan/sw.js"},
      // "Every Day" — Paulo & Luna's 16-bit life organizer (static files in public/everydaylife-app/, sync API in app/everydaylife-app/api)
      {source:"/everydaylife-app",destination:"/everydaylife-app/index.html"},
      {source:"/everyday",destination:"/everydaylife-app/index.html"},
      // "Maker" — Paulo & Luna's character studio with guided camera (static files in public/maker/, APIs in app/maker/api)
      {source:"/maker",destination:"/maker/index.html"},
      // "Maker Animate" — face-tracked cartoon character, lip sync, cartoon voice, recording (static file in public/maker/animate/)
      {source:"/maker/animate",destination:"/maker/animate/index.html"},
      // "Sound Studio 16" — phone recording → studio voice, runs fully in the browser (static files in public/soundstudio/)
      {source:"/soundstudio",destination:"/soundstudio/index.html"},
    ],
    afterFiles:[],
    fallback:[],
  }},
  async headers(){return [
    {source:"/:path*",headers:[
      {key:"X-Content-Type-Options",value:"nosniff"},
      {key:"X-Frame-Options",value:"DENY"},
      {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
      {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()"},
    ]},
    // Maker needs the camera (guided photo capture); later entries override the site-wide policy above.
    {source:"/maker",headers:[{key:"Permissions-Policy",value:"camera=(self), microphone=(), geolocation=()"}]},
    {source:"/maker/:path*",headers:[{key:"Permissions-Policy",value:"camera=(self), microphone=(), geolocation=()"}]},
    // Maker Animate also needs the microphone (lip sync + cartoon voice changer).
    {source:"/maker/animate",headers:[{key:"Permissions-Policy",value:"camera=(self), microphone=(self), geolocation=()"},{key:"Cache-Control",value:"no-cache"}]},
    {source:"/maker/animate/:path*",headers:[{key:"Permissions-Policy",value:"camera=(self), microphone=(self), geolocation=()"}]},
    {source:"/badsamaritan-sw.js",headers:[
      {key:"Cache-Control",value:"no-cache"},
      {key:"Content-Type",value:"application/javascript; charset=utf-8"},
    ]},
    // Private projects: no search engines, no AI crawlers (see PRIVATE_PROJECTS above).
    {source:`/:project(${PRIVATE_PROJECTS})`,headers:[NO_INDEX]},
    {source:`/:project(${PRIVATE_PROJECTS})/:path*`,headers:[NO_INDEX]},
    {source:"/badsamaritan-sw.js",headers:[NO_INDEX]},
    {source:"/api/:path*",headers:[NO_INDEX]},
    {source:"/soundstudio/index.html",headers:[NO_INDEX,{key:"Cache-Control",value:"no-cache"}]},
    {source:"/soundstudio/vendor/:path*",headers:[NO_INDEX,{key:"Cache-Control",value:"public, max-age=31536000, immutable"}]},
    {source:"/mockup-templates/:asset*.avif",headers:[
      {key:"Cache-Control",value:"public, max-age=31536000, immutable"},
    ]},
  ]},
};

export default nextConfig;
