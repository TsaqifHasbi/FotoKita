# FotoKita

**Live:** https://foto-kita-photobooth.vercel.app
**Repository:** https://github.com/TsaqifHasbi/FotoKita

FotoKita is a browser-based photobooth. You open it, allow your camera, and get a photo strip in a few minutes, with no app to install. It also lets two people in different cities appear in the same strip without being on a video call at the same time.

All camera processing, including hand-gesture detection and background removal, runs on the user's device. Live camera frames are never uploaded to a server.

---

## Who it is for

- **Solo users** who want a quick photobooth strip with filters, frames, and stickers.
- **Couples and friends in long-distance relationships (LDR)** who want a photo together even when they live far apart and keep different schedules.

---

## Main features

### 1. Solo Booth (`/studio`)

- Camera picker, mirror toggle, and a 3, 5, or 10 second timer.
- Auto-capture or manual shutter, a screen flash, and a shutter sound that can be muted.
- Upload from the gallery instead of using the camera, and retake any single slot.
- Layouts: 4-Cut Classic, 2x2 Grid, 3-Cut, and Polaroid.
- Eight filter presets (Original, Soft Korean Glow, Film Kodak Warm, B&W High Contrast, Y2K Digicam, Vintage Sepia, Cool Matte, Vivid Pop) plus brightness and contrast sliders. The downloaded file looks exactly like the live preview, and photos are cropped, never stretched.
- Editor after shooting:
  - Solid colors with a custom color picker and hex input, gradients, and paper patterns (Pastel Grid, Polka Dots, Y2K Checker, Candy Stripes) whose colors can be changed.
  - Football club patterns (Barcelona, Manchester United, Real Madrid) with optional anthem playback.
  - Character patterns (Dr. Doom, Iron Man, Captain America), with adjustable logo size and spacing.
  - Custom captions with a timestamp, and drag-and-drop stickers that can be resized, rotated, or deleted.
- Export as a high-resolution PNG, an animated GIF, or a WebM video in which the photos inside the card cycle.

### 2. Gesture controls

FotoKita reads hand gestures from the camera using MediaPipe Hand Landmarker, running locally in the browser.

- **Peace sign:** either blurs the screen in real time (with an intensity slider) or works as a hands-free shutter. Hold it for 1.5 seconds to start the countdown.
- **Thumbs up** moves to the next slot. **Fist** cancels the countdown.
- **FaceTime-style reactions:** gestures trigger animated on-screen effects, similar to the reactions in iPhone FaceTime.
- Optional hand skeleton overlay for checking that detection is working.

### 3. Async LDR Draft (`/ldr`)

Two people take their photos at different times, and the app combines them into one strip.

1. **Person A** picks a layout and a background theme (Cozy Cafe, Sunset Beach, Tokyo Neon, Minimalist Studio, Pastel Room, Garden Picnic, or a custom upload). Their background is removed in the browser with MediaPipe Selfie Segmenter. A split-screen mode is available for those who want to keep their real background.
2. Person A shares a link or a downloadable QR code, and can lock it with a 4-digit PIN.
3. **Person B** opens the link and sees Person A as a semi-transparent "ghost" inside their own camera view. They can adjust scale, position, flip, and layer order to line up poses, such as making a heart together or matching shoulder height.
4. Both cutouts are combined over the same theme with a shared color grade so the two people look like they were lit in the same room. Then either person can add frames, captions, and stickers and download the result.

Drafts are stored in a private bucket, served only through short-lived signed URLs, and deleted automatically after they expire (3 days on Free, 7 days on Pro) by a daily cleanup job.

### 4. Accounts and plans

| | Guest | Free | Pro |
|---|---|---|---|
| Solo Booth and basic gestures | Yes | Yes | Yes |
| Create and join LDR drafts | No | Yes, standard themes | Yes, all themes |
| Draft lifetime | n/a | 3 days | 7 days |
| Watermark on exports | Yes | Yes | No |
| Premium frames, themes, background bokeh | No | No | Yes |
| Upload custom frames and backgrounds | No | No | Yes |

- Sign in with email and password (with an email confirmation step) or with Google.
- Pro is available as a weekly or monthly plan, paid by QRIS or bank transfer. The QRIS code is generated with the exact amount already filled in.

### 5. Admin dashboard (`/admin`)

- Totals for users, Pro subscribers, active LDR drafts, and assets.
- Upload and manage frames, backgrounds, and stickers, mark them Free or Pro, and switch them on or off.
- Search users, change their role, and delete accounts after a confirmation step.
- Review transactions and manage payment methods.
- Frame analytics that show which borders and patterns are used most.

---

## Tech stack

| Area | Tools |
|---|---|
| Framework | Next.js (App Router), TypeScript |
| UI | Tailwind CSS, Framer Motion, Lucide React |
| State | Zustand |
| Computer vision | `@mediapipe/tasks-vision` (Hand Landmarker, Image Segmenter), GPU with CPU fallback |
| Rendering | HTML Canvas: 60 FPS live preview, export at 2x device pixel ratio |
| Backend | Next.js Route Handlers |
| Database, auth, storage | Supabase (Postgres with Row Level Security, Auth, private and public Storage buckets) |
| Sign-in | Email and password, Google Identity Services |
| Hosting | Vercel, with a daily cron job for draft cleanup |

---

## Privacy at a glance

- The camera feed and gesture detection stay in the browser.
- Only the finished LDR cutouts are uploaded, to a private bucket, and they are deleted when the draft expires.
- Google sign-in reads only your email, name, and profile picture.
- Users can ask for their account to be deleted.

Full details: [Privacy Policy](https://foto-kita-photobooth.vercel.app/privacy) and [Terms of Service](https://foto-kita-photobooth.vercel.app/terms).

---

## Credits

Barcelona FC, Manchester United, Iron Man, and Captain America icons by [Icons8](https://icons8.com).
