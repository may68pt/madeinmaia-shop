import type { NextConfig } from "next";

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
    // Every Day records voice notes in the chat; the Observatório uses the camera (sky through the phone) and the location (which sky is overhead).
    {source:"/everydaylife-app",headers:[{key:"Permissions-Policy",value:"camera=(self), microphone=(self), geolocation=(self)"}]},
    {source:"/everydaylife-app/:path*",headers:[{key:"Permissions-Policy",value:"camera=(self), microphone=(self), geolocation=(self)"}]},
    {source:"/everyday",headers:[{key:"Permissions-Policy",value:"camera=(self), microphone=(self), geolocation=(self)"}]},
    {source:"/badsamaritan-sw.js",headers:[
      {key:"Cache-Control",value:"no-cache"},
      {key:"Content-Type",value:"application/javascript; charset=utf-8"},
    ]},
    // A Ponte (Every Day x Bad Samaritan raids): shared panels/art, never indexed; scripts revalidate so fixes land at once
    {source:"/ponte/:path*",headers:[
      {key:"X-Robots-Tag",value:"noindex, nofollow, noarchive, nosnippet, noimageindex, noai, noimageai"},
      {key:"Cache-Control",value:"no-cache"},
    ]},
    {source:"/mockup-templates/:asset*.avif",headers:[
      {key:"Cache-Control",value:"public, max-age=31536000, immutable"},
    ]},
  ]},
};

export default nextConfig;
