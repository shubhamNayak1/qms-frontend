import React, { useEffect, useState } from 'react';
import { Box } from '@mui/material';

/** Width by height of a picture, once it is loaded. */
const useRatio = (src) => {
  const [ratio, setRatio] = useState(1);
  useEffect(() => {
    if (!src) return;
    const img = new Image();
    img.onload = () => setRatio(img.width / img.height || 1);
    img.src = src;
  }, [src]);
  return ratio;
};
const fit = (ratio, w, h) => (ratio * h > w ? { w, h: w / ratio } : { w: ratio * h, h });

const pen = document.createElement('canvas').getContext('2d');
const FONT = 'Helvetica, Arial, sans-serif';
const widthOf = (text) => { pen.font = `bold 100px ${FONT}`; return pen.measureText(text).width / 100; };
const sizeToFit = (text, max, room) => Math.min(max, room / Math.max(widthOf(text), 0.01));

export const SAMPLE = { record: 'DOC-SOP-0001', version: '1.0', title: 'Cleaning of the mixing room' };
const KINDS = {
  download: { banner: 'UNCONTROLLED COPY', colour: '#808080', foot: 'UNCONTROLLED COPY' },
  copy: { banner: 'CONTROLLED COPY CC-001', colour: '#b02020', foot: 'CONTROLLED COPY DOC-SOP-0001/CC-001' },
  draft: { banner: 'NOT EFFECTIVE - DO NOT USE', colour: '#b02020', foot: 'NOT EFFECTIVE' },
};
const W = 595, H = 842;

/** An A4 page in points, drawn with the same measures as the server (DmsCopyWatermarkService). */
const StampPreview = ({ f, kind, user }) => {
  const logoRatio = useRatio(f.companyLogo), pictureRatio = useRatio(f.stampPicture);
  const { banner, colour, foot } = KINDS[kind];
  const now = new Date();
  const date = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const time = `${date} ${now.toTimeString().slice(0, 5)}`;
  const top = f.stampPosition === 'TOP', angle = f.stampPosition === 'DIAGONAL' ? 45 : 0;
  const at = { SMALL: 0, MEDIUM: 1, LARGE: 2 }[f.stampSize];

  const logo = f.companyLogo && f.logoPosition !== 'NONE' ? fit(logoRatio, f.logoHeight * 2.8, f.logoHeight) : null;
  const logoX = logo && { LEFT: 24, CENTER: (W - logo.w) / 2, RIGHT: W - 24 - logo.w }[f.logoPosition];
  const inMiddle = f.logoPosition === 'CENTER';

  const largest = (top ? [12, 17, 24] : [26, 36, 46])[at];
  const high = (top ? [14, 20, 28] : [45, 75, 110])[at];
  const picture = f.stampPicture && kind !== 'draft' ? fit(pictureRatio, high * 2.5, high) : null;
  const pictureRoom = picture && top ? picture.w + 8 : 0;
  const size = sizeToFit(banner, largest, angle ? W * Math.SQRT2 - 60 : !top ? W - 80 : W - pictureRoom - Math.max(200, logo && !inMiddle ? 2 * logo.w + 64 : 0));
  const y = top ? 10 + largest * 0.75 + (logo && inMiddle ? logo.h + 2 : 0) : H / 2;
  const x = W / 2 + pictureRoom / 2;

  const markY = top ? H / 2 : H * 0.73, flat = f.watermarkAngle === 0;
  const room = flat ? W * 0.75 : Math.min((H - markY - 60) * 2 * Math.SQRT2, W * 1.1);
  const text = (f.watermarkText || 'Watermark text').replace(/\{(\w+)\}/g, (m, k) => ({ ...SAMPLE, user, date, time }[k] ?? m));
  const lines = f.watermarkType === 'TEXT' ? [text] : [user, time];
  const markLogo = f.watermarkType === 'LOGO' && f.companyLogo ? fit(logoRatio, Math.min(room, W * 0.45), 150) : null;

  return (
    <Box component="svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Preview of a page" fontFamily={FONT}
         sx={{ display: 'block', width: '100%', bgcolor: '#fff', borderRadius: 1, boxShadow: '0 1px 3px rgba(16,24,40,.12), 0 8px 24px rgba(16,24,40,.08)' }}>
      <text x={60} y={100} fontSize={17} fontWeight={700} fill="#222">{SAMPLE.title}</text>
      {Array.from({ length: 26 }).map((_, i) => <rect key={i} x={60} y={122 + i * 23} width={[470, 430, 455, 300][i % 4]} height={7} rx={3} fill="#e6eaf0" />)}

      {f.watermarkType !== 'NONE' && (
        <g transform={`translate(${W / 2} ${markY}) rotate(${flat ? 0 : -45})`} opacity={f.watermarkStrength / 100}>
          {markLogo ? <image href={f.companyLogo} x={-markLogo.w / 2} y={-markLogo.h / 2} width={markLogo.w} height={markLogo.h} />
            : f.watermarkType !== 'LOGO' && lines.map((l, i) => (
              <text key={i} y={i * 24} textAnchor="middle" fontWeight={700} fill="#6e6e6e" fontSize={sizeToFit(l, lines.length === 1 ? 44 : i ? 17 : 34, room)}>{l}</text>
            ))}
        </g>
      )}

      <g transform={`translate(${x} ${y}) rotate(${-angle})`} opacity={f.stampStrength / 100}>
        {picture && (top
          ? <image href={f.stampPicture} x={-(widthOf(banner) * size) / 2 - pictureRoom / 2 - 4 - picture.w / 2} y={-size * 0.36 - picture.h / 2} width={picture.w} height={picture.h} />
          : <image href={f.stampPicture} x={-picture.w / 2} y={-size * 0.75 - 8 - picture.h} width={picture.w} height={picture.h} />)}
        <text textAnchor="middle" fontSize={size} fontWeight={700} fill={colour}>{banner}</text>
      </g>

      {logo && <image href={f.companyLogo} x={logoX} y={8} width={logo.w} height={logo.h} />}

      <g fontSize={7.5} fontWeight={700} fill="#404040">
        <text x={24} y={H - 22}>{SAMPLE.record} v{SAMPLE.version} · {SAMPLE.title}</text>
        <text x={24} y={H - 12}>{foot} · {time} · {user}</text>
      </g>
      <rect x={W - 56} y={H - 56} width={46} height={46} fill="#222" />
      <text x={W - 33} y={H - 29} fontSize={12} fontWeight={700} fill="#fff" textAnchor="middle">QR</text>
    </Box>
  );
};

export default StampPreview;
