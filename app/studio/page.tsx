'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { type User } from '@supabase/supabase-js';
import SubtitleControls, {
  getCanvasFontFamily,
  getSubtitleAnimationClass,
  getSubtitleFontStyle,
  getSubtitleWordClass,
  playSubtitleSound,
  SUBTITLE_FONTS,
  type SubtitleAnimation,
  type SubtitleSound,
} from '../components/SubtitleControls';
import Starfield from '../components/Starfield';
import { getSupabaseBrowserClient, getUserProfile } from '../../lib/supabase';

interface SubtitleItem {
  startTime: string;
  endTime: string;
  text: string;
  translatedText?: string;
}

type TranslationLanguage = 'none' | 'English' | 'Chinese' | 'Thai' | 'Vietnamese' | 'Korean' | 'Japanese';

function parseTimeToSeconds(timeStr: string): number {
  const parts = timeStr.split(':');
  if (parts.length === 2) {
    const minutes = parseFloat(parts[0]) || 0;
    const seconds = parseFloat(parts[1]) || 0;
    return minutes * 60 + seconds;
  }
  return parseFloat(timeStr) || 0;
}

function writeAscii(view: DataView, offset: number, value: string) {
  for (let i = 0; i < value.length; i++) {
    view.setUint8(offset + i, value.charCodeAt(i));
  }
}

function encodeWav(audioBuffer: AudioBuffer): Blob {
  const channelCount = 1;
  const sampleRate = audioBuffer.sampleRate;
  const dataLength = audioBuffer.length * channelCount * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channelCount * 2, true);
  view.setUint16(32, channelCount * 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataLength, true);

  const samples = audioBuffer.getChannelData(0);
  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

async function extractMonoWav(file: File): Promise<File> {
  const AudioContextClass = window.AudioContext;
  const decodeContext = new AudioContextClass();

  try {
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await decodeContext.decodeAudioData(arrayBuffer);
    const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const resampled = await offline.startRendering();
    const wav = encodeWav(resampled);
    return new File([wav], `${file.name.replace(/\.[^.]+$/, '')}.wav`, { type: 'audio/wav' });
  } finally {
    await decodeContext.close();
  }
}

export default function LaoSubStudio() {
  const [file, setFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [isVideo, setIsVideo] = useState<boolean>(true);
  const [subtitles, setSubtitles] = useState<SubtitleItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [plan, setPlan] = useState<'free' | 'plus' | 'pro'>('free');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authIsRegister, setAuthIsRegister] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [showActivationModal, setShowActivationModal] = useState(false);
  const [activationCode, setActivationCode] = useState('');
  const [activationError, setActivationError] = useState<string | null>(null);
  const [activationSubmitting, setActivationSubmitting] = useState(false);
  const [upgradePrompt, setUpgradePrompt] = useState<string | null>(null);
  const [targetLanguage, setTargetLanguage] = useState<TranslationLanguage>('none');
  const [showOriginal, setShowOriginal] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);

  // ตั้งค่าสไตล์ซับไตเติลขั้นสูง
  const [fontFamily, setFontFamily] = useState<string>('Noto Sans Lao');
  const [textColor, setTextColor] = useState<string>('#FFFFFF');
  const [bgColor, setBgColor] = useState<string>('transparent');
  const [hasOutline, setHasOutline] = useState<boolean>(true);
  const [isBold, setIsBold] = useState<boolean>(true);
  const [fontSize, setFontSize] = useState<number>(22);
  const [bottomPosition, setBottomPosition] = useState<number>(18); // ระยะห่างจากขอบล่าง (%)
  const [animation, setAnimation] = useState<SubtitleAnimation>('pop');
  const [highlightColor, setHighlightColor] = useState<string>('#FACC15');
  const [sound, setSound] = useState<SubtitleSound>('off');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSoundSubtitle = useRef('');

  useEffect(() => {
    let active = true;
    let supabase: ReturnType<typeof getSupabaseBrowserClient>;
    try {
      supabase = getSupabaseBrowserClient();
    } catch (error) {
      const timer = window.setTimeout(() => {
        if (active) {
          setProfileError(error instanceof Error ? error.message : 'Supabase ບໍ່ພ້ອມໃຊ້ງານ');
          setProfileLoading(false);
        }
      }, 0);
      return () => {
        active = false;
        window.clearTimeout(timer);
      };
    }

    const syncSession = async (session: { access_token: string; user: User } | null) => {
      if (!session) {
        if (active) {
          setAuthUser(null);
          setPlan('free');
          setExpiresAt(null);
          setProfileError(null);
          setProfileLoading(false);
        }
        return;
      }

      if (active) {
        setAuthUser(session.user);
        setProfileLoading(true);
      }
      try {
        const profile = await getUserProfile(session.access_token);
        if (active) {
          setPlan(profile.plan);
          setExpiresAt(profile.expires_at);
          setProfileError(null);
        }
      } catch (error) {
        if (active) {
          setProfileError(error instanceof Error ? error.message : 'ບໍ່ສາມາດໂຫຼດຂໍ້ມູນສະມາຊິກໄດ້');
        }
      } finally {
        if (active) setProfileLoading(false);
      }
    };

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        if (active) {
          setProfileError(error.message);
          setProfileLoading(false);
        }
        return;
      }
      void syncSession(data.session);
    }).catch((error: unknown) => {
      if (active) {
        setProfileError(error instanceof Error ? error.message : 'ບໍ່ສາມາດກວດສອບ session ໄດ້');
        setProfileLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      void syncSession(session);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleAuth = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthSubmitting(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const supabase = getSupabaseBrowserClient();
      if (authIsRegister) {
        const { data, error } = await supabase.auth.signUp({ email: authEmail, password: authPassword });
        if (error) throw error;
        if (!data.session) {
          setAuthNotice('ສະໝັກສຳເລັດ ກະລຸນາກວດອີເມວເພື່ອຢືນຢັນບັນຊີ');
          return;
        }
        const profile = await getUserProfile(data.session.access_token);
        setPlan(profile.plan);
        setExpiresAt(profile.expires_at);
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword });
        if (error) throw error;
        if (!data.session) throw new Error('ບໍ່ພົບ session ຫຼັງເຂົ້າສູ່ລະບົບ');
        const profile = await getUserProfile(data.session.access_token);
        setPlan(profile.plan);
        setExpiresAt(profile.expires_at);
      }
      setAuthError(null);
      setAuthNotice(null);
      setShowAuthModal(false);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'ບໍ່ສາມາດຢືນຢັນບັນຊີໄດ້');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleGoogleAuth = async () => {
    setAuthSubmitting(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const { error } = await getSupabaseBrowserClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'ບໍ່ສາມາດເຂົ້າສູ່ລະບົບດ້ວຍ Google ໄດ້');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    try {
      const { error } = await getSupabaseBrowserClient().auth.signOut();
      if (error) throw error;
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'ອອກຈາກລະບົບບໍ່ສຳເລັດ');
    }
  };

  const handleActivation = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!authUser) {
      setShowActivationModal(false);
      setAuthIsRegister(false);
      setAuthError(null);
      setAuthNotice('ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນກອກລະຫັດ');
      setShowAuthModal(true);
      return;
    }

    setActivationSubmitting(true);
    setActivationError(null);
    try {
      const { data, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
      if (sessionError) throw sessionError;
      if (!data.session) throw new Error('Session ໝົດອາຍຸ ກະລຸນາເຂົ້າສູ່ລະບົບໃໝ່');

      const response = await fetch('/api/redeem', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({ code: activationCode, userId: authUser.id }),
      });
      const result: { profile?: { plan: 'plus' | 'pro'; expires_at: string }; error?: string } =
        await response.json();
      if (!response.ok || !result.profile) {
        throw new Error(result.error ?? 'ບໍ່ສາມາດເປີດໃຊ້ລະຫັດໄດ້');
      }

      setPlan(result.profile.plan);
      setExpiresAt(result.profile.expires_at);
      setActivationCode('');
      setActivationError(null);
      setShowActivationModal(false);
      setProfileError(null);
    } catch (error) {
      setActivationError(error instanceof Error ? error.message : 'ບໍ່ສາມາດເປີດໃຊ້ລະຫັດໄດ້');
    } finally {
      setActivationSubmitting(false);
    }
  };

  const applyPreset = (preset: 'tiktok-white' | 'tiktok-yellow' | 'box-dark' | 'box-light') => {
    if (preset === 'tiktok-white') {
      setTextColor('#FFFFFF');
      setBgColor('transparent');
      setHasOutline(true);
      setIsBold(true);
    } else if (preset === 'tiktok-yellow') {
      setTextColor('#FACC15');
      setBgColor('transparent');
      setHasOutline(true);
      setIsBold(true);
    } else if (preset === 'box-dark') {
      setTextColor('#FFFFFF');
      setBgColor('rgba(0, 0, 0, 0.78)');
      setHasOutline(false);
      setIsBold(false);
    } else if (preset === 'box-light') {
      setTextColor('#0F172A');
      setBgColor('rgba(255, 255, 255, 0.92)');
      setHasOutline(false);
      setIsBold(true);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    if (plan !== 'pro' && selected.size > 4.5 * 1024 * 1024) {
      e.target.value = '';
      setUpgradePrompt('ອັບໂຫຼດໄຟລ໌ໃຫຍ່ກວ່າ 4.5 MB ແມ່ນສິດທິສຳລັບສະມາຊິກ Pro');
      return;
    }

    setFile(selected);
    setMediaUrl(URL.createObjectURL(selected));
    setIsVideo(selected.type.startsWith('video/'));
    setSubtitles([]);
    setError(null);
  };

  const handleTranscribe = async () => {
    if (!file) return;

    if (file.size > 4.5 * 1024 * 1024) {
      if (plan !== 'pro') {
        setUpgradePrompt('ການອັບໂຫຼດໄຟລ໌ໃຫຍ່ກວ່າ 4.5 MB ແມ່ນສິດທິສຳລັບສະມາຊິກ Pro');
        return;
      }
    }

    setLoading(true);
    setError(null);

    try {
      let uploadFile = file;
      if (file.type.startsWith('video/') || file.size > 4.5 * 1024 * 1024) {
        setError('ກຳລັງແຍກສຽງ ແລະປ່ຽນສາຍສຽງເປັນ WAV 16kHz Mono...');
        uploadFile = await extractMonoWav(file);
        setError(null);
      }

      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('targetLanguage', plan === 'pro' ? targetLanguage : 'none');

      const res = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'ເກີດຂໍ້ຜິດພາດໃນການຖອດສຽງ');
      }

      setSubtitles(data.subtitles || []);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'ບໍ່ສາມາດເຊື່ອມຕໍ່ລະບົບ AI ໄດ້';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleTextEdit = (index: number, field: 'text' | 'translatedText', newText: string) => {
    const updated = [...subtitles];
    updated[index] = { ...updated[index], [field]: newText };
    setSubtitles(updated);
  };

  const handleDownloadSRT = () => {
    if (subtitles.length === 0) return;

    const srtContent = subtitles
      .map((sub, idx) => {
        const start = `00:${sub.startTime.replace('.', ',')}0`;
        const end = `00:${sub.endTime.replace('.', ',')}0`;
        const subtitleText = sub.translatedText
          ? `${sub.text}\n${sub.translatedText}`
          : sub.text;
        return `${idx + 1}\n${start} --> ${end}\n${subtitleText}\n`;
      })
      .join('\n');

    const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'laosub-subtitles.srt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportVideo = async () => {
    const video = videoRef.current;
    if (!video || !isVideo || !file) {
      setError('ກະລຸນາເລືອກໄຟລ໌ວິດີໂອກ່ອນສົ່ງອອກ');
      return;
    }
    if (subtitles.length === 0) {
      setError('ກະລຸນາສ້າງຊັບໄຕເຕິລກ່ອນສົ່ງອອກວິດີໂອ');
      return;
    }

    setExporting(true);
    setError(null);
    await document.fonts.ready;
    const selectedFontStyle = getSubtitleFontStyle(fontFamily);
    const canvasFontFamily = getCanvasFontFamily(fontFamily);
    const canvasFontWeight = isBold
      ? 700
      : typeof selectedFontStyle.fontWeight === 'number' ? selectedFontStyle.fontWeight : 400;
    const canvasFontStyle = selectedFontStyle.fontStyle === 'italic' ? 'italic ' : '';
    const canvasFont = (size: number) => `${canvasFontStyle}${canvasFontWeight} ${size}px ${canvasFontFamily}`;

    const canvas = document.createElement('canvas');
    const targetHeight = plan === 'free' ? 720 : 1080;
    const targetWidth = plan === 'free' ? 1280 : 1920;
    const sourceWidth = video.videoWidth || targetWidth;
    const sourceHeight = video.videoHeight || targetHeight;
    const scale = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
    canvas.width = Math.max(2, Math.round((sourceWidth * scale) / 2) * 2);
    canvas.height = Math.max(2, Math.round((sourceHeight * scale) / 2) * 2);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setExporting(false);
      setError('ບ່ອນວາງວິດີໂອ Canvas ບໍ່ສາມາດໃຊ້ໄດ້ໃນບຣາວເຊີນີ້');
      return;
    }

    const captureVideo = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };
    const captured = captureVideo.captureStream
      ? captureVideo.captureStream()
      : captureVideo.mozCaptureStream
        ? captureVideo.mozCaptureStream()
        : null;

    const canvasStream = canvas.captureStream(30);
    const outputStream = new MediaStream(canvasStream.getVideoTracks());
    captured?.getAudioTracks().forEach((track) => outputStream.addTrack(track));

    const supportedTypes = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType = supportedTypes.find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      setExporting(false);
      setError('ບຣາວເຊີນີ້ບໍ່ຮອງຮັບ MediaRecorder');
      return;
    }

    const recorder = new MediaRecorder(outputStream, {
      mimeType,
      videoBitsPerSecond: plan === 'free' ? 4_000_000 : 8_000_000,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    const finish = () => {
      if (recorder.state !== 'inactive') recorder.stop();
    };

    recorder.onstop = () => {
      cancelAnimationFrame(animationFrame);
      video.pause();
      canvasStream.getTracks().forEach((track) => track.stop());
      captured?.getTracks().forEach((track) => track.stop());

      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'laosub-export.webm';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExporting(false);
    };

    const exportFontSize = Math.max(18, fontSize * canvas.width / 1280);
    const wrapText = (text: string, maxWidth: number, size: number): string[] => {
      ctx.font = canvasFont(size);
      const lines: string[] = [];
      let line = '';
      for (const char of text) {
        const next = line + char;
        if (ctx.measureText(next).width > maxWidth && line) {
          lines.push(line);
          line = char;
        } else {
          line = next;
        }
      }
      if (line) lines.push(line);
      return lines;
    };

    let animationFrame = 0;
    const drawFrame = () => {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      if (plan === 'free') {
        const watermarkFontSize = Math.max(16, Math.round(canvas.width * 0.025));
        ctx.save();
        ctx.font = `700 ${watermarkFontSize}px Arial, sans-serif`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        const watermark = 'Laosub Ai';
        const padding = watermarkFontSize * 0.45;
        const watermarkWidth = ctx.measureText(watermark).width;
        const right = canvas.width * 0.035;
        const bottom = canvas.height * 0.035;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        ctx.fillRect(
          right - watermarkWidth - padding,
          canvas.height - bottom - watermarkFontSize - padding,
          watermarkWidth + padding * 2,
          watermarkFontSize + padding
        );
        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.fillText(watermark, right, canvas.height - bottom);
        ctx.restore();
      }

      const time = video.currentTime;
      const active = subtitles.find((sub) => (
        time >= parseTimeToSeconds(sub.startTime) &&
        time <= parseTimeToSeconds(sub.endTime)
      ));

      if (active) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';

        const maxWidth = canvas.width * 0.92;
        const primarySize = exportFontSize;
        const translationSize = exportFontSize * 0.78;
        const renderedLines = [
          ...wrapText(active.text, maxWidth - primarySize, primarySize).map((text) => ({
            text,
            fontSize: primarySize,
          })),
          ...(active.translatedText
            ? wrapText(active.translatedText, maxWidth - translationSize, translationSize).map((text) => ({
                text,
                fontSize: translationSize,
              }))
            : []),
        ];
        const lineHeights = renderedLines.map((line) => line.fontSize * 1.28);
        const blockHeight = lineHeights.reduce((height, lineHeight) => height + lineHeight, 0);
        const centerY = canvas.height * (1 - bottomPosition / 100);
        const topY = centerY - blockHeight / 2;

        if (bgColor !== 'transparent') {
          ctx.fillStyle = bgColor;
          ctx.fillRect(
            canvas.width * 0.04,
            topY - exportFontSize * 0.25,
            canvas.width * 0.92,
            blockHeight + exportFontSize * 0.5
          );
        }

        let lineTop = topY;
        renderedLines.forEach((line, index) => {
          const lineHeight = lineHeights[index];
          const y = lineTop + lineHeight / 2;
          ctx.font = canvasFont(line.fontSize);
          if (hasOutline) {
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = Math.max(2, line.fontSize * 0.12);
            ctx.strokeText(line.text, canvas.width / 2, y, maxWidth);
          }
          ctx.fillStyle = textColor;
          ctx.fillText(line.text, canvas.width / 2, y, maxWidth);
          lineTop += lineHeight;
        });
        ctx.restore();
      }

      if (!video.ended) animationFrame = requestAnimationFrame(drawFrame);
    };

    video.addEventListener('ended', finish, { once: true });
    video.currentTime = 0;
    recorder.start(250);
    drawFrame();

    try {
      await video.play();
    } catch {
      finish();
      setError('ບຣາວເຊີນບໍ່ອະນຸຍາດໃຫ້ຫຼິ້ນວິດີໂອອັດຕະໂນມັດ');
    }
  };

  const activeSubtitle = subtitles.find((sub) => {
    const start = parseTimeToSeconds(sub.startTime);
    const end = parseTimeToSeconds(sub.endTime);
    return currentTime >= start && currentTime <= end;
  });
  const activeSubtitleIndex = activeSubtitle ? subtitles.indexOf(activeSubtitle) : -1;

  const handleSubtitleDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const video = videoRef.current;
    if (!video) return;
    const bounds = video.getBoundingClientRect();
    const nextPosition = ((bounds.bottom - event.clientY) / bounds.height) * 100;
    setBottomPosition(Math.min(88, Math.max(5, nextPosition)));
  };

  // เอฟเฟกต์ขอบตัวอักษรคมชัดสไตล์ TikTok
  const textOutlineStyle = hasOutline
    ? '2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 0 3px 6px rgba(0,0,0,0.85)'
    : 'none';
  const activeWords = activeSubtitle?.text.split(/\s+/) ?? [];
  const activeStartTime = activeSubtitle ? parseTimeToSeconds(activeSubtitle.startTime) : 0;
  const activeEndTime = activeSubtitle ? parseTimeToSeconds(activeSubtitle.endTime) : 0;
  const activeDuration = Math.max(0.001, activeEndTime - activeStartTime);
  const subtitleProgress = activeSubtitle
    ? Math.min(1, Math.max(0, (currentTime - activeStartTime) / activeDuration))
    : 0;
  const activeWordIndex = activeSubtitle
    ? Math.min(activeWords.length - 1, Math.floor(subtitleProgress * activeWords.length))
    : -1;
  const isWordProgressive = animation === 'word' || animation === 'typeword';
  const visibleWordCount = isWordProgressive ? Math.max(0, activeWordIndex + 1) : activeWords.length;
  const visibleText = activeSubtitle?.text.slice(
    0,
    Math.max(1, Math.ceil(subtitleProgress * activeSubtitle.text.length))
  );
  const soundCue = activeSubtitleIndex < 0 ? '' : String(activeSubtitleIndex);

  useEffect(() => {
    if (!soundCue) {
      lastSoundSubtitle.current = '';
      return;
    }
    if (lastSoundSubtitle.current !== soundCue) {
      playSubtitleSound(sound);
      lastSoundSubtitle.current = soundCue;
    }
  }, [sound, soundCue]);

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-[#050508] text-slate-100">
      <Starfield />
      <div className="relative z-10">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800/80 bg-[#050508]/90 px-4 py-3 backdrop-blur-xl sm:px-6 sm:py-4">
        <div className="flex items-center gap-2.5">
          <span className="bg-gradient-to-tr from-indigo-600 to-violet-500 text-white font-bold px-2.5 py-1 rounded-lg text-lg shadow">
            LA
          </span>
          <h1 className="text-lg font-bold tracking-tight sm:text-xl">
            Laosub <span className="text-indigo-400">Ai</span>
          </h1>
        </div>
        <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
          <span className="hidden sm:inline text-xs text-slate-300 bg-slate-800 border border-slate-700 px-3 py-1 rounded-full">
            AI ຖອດສຽງພາສາລາວອັດຕະໂນມັດ
          </span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-2 text-right text-xs font-semibold text-slate-200">
              {profileLoading
                ? 'ກຳລັງໂຫຼດບັນຊີ...'
                : !authUser
                ? '🆓 ແພັກເກດ: Free (720p)'
                : plan === 'plus'
                  ? '✨ ແພັກເກດ: Plus (1080p)'
                  : '👑 ແພັກເກດ: Pro (1080p + ແປ 2 ພາສາ)'}
            </span>
            {authUser && (
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-900 cursor-pointer"
              >
                ອອກຈາກລະບົບ
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!authUser) {
                  setAuthIsRegister(false);
                  setAuthError(null);
                  setAuthNotice('ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນກອກລະຫັດ');
                  setShowAuthModal(true);
                  return;
                }
                setActivationCode('');
                setActivationError(null);
                setShowActivationModal(true);
              }}
              className="rounded-xl border border-indigo-500/50 bg-indigo-500/10 px-3 py-2 text-xs font-bold text-indigo-200 transition hover:bg-indigo-500/20 cursor-pointer"
            >
              🔑 ໃສ່ລະຫັດອັບເກຣດ
            </button>
          </div>
        </div>
      </header>
      {profileError && (
        <div role="alert" className="mx-auto mt-4 max-w-6xl px-4 text-sm text-amber-200 sm:px-6">
          {profileError}
        </div>
      )}
      {authUser && expiresAt && (
        <p className="mx-auto mt-2 max-w-6xl px-4 text-right text-xs text-slate-500 sm:px-6">
          ໝົດອາຍຸ: {new Date(expiresAt).toLocaleDateString('lo-LA')}
        </p>
      )}

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-12 lg:gap-8">
        {/* ฝั่งซ้าย: วิดีโอพรีวิว + แผงปรับแต่งซับ */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="relative flex min-h-[320px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 p-3 sm:min-h-[420px] sm:p-4">
            {mediaUrl ? (
              <div className="relative inline-flex justify-center max-w-full">
                {isVideo ? (
                  <video
                    ref={videoRef}
                    src={mediaUrl}
                    controls
                    muted={videoMuted}
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    onSeeked={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    onVolumeChange={(e) => setVideoMuted(e.currentTarget.muted)}
                    className="max-h-[480px] rounded-xl w-auto shadow-lg"
                  />
                ) : (
                  <audio
                    src={mediaUrl}
                    controls
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    className="w-full my-12"
                  />
                )}

                {/* กล่องแสดงซับไตเติลพอดีกับกรอบวิดีโอ */}
                {activeSubtitle && !showOriginal && (
                  <div
                    className="absolute left-3 right-3 flex justify-center pointer-events-none transition-all duration-150"
                    style={{ bottom: `${bottomPosition}%` }}
                  >
                    <span
                      key={`${activeSubtitleIndex}-${animation}`}
                      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
                      onPointerMove={handleSubtitleDrag}
                      onPointerUp={(event) => event.currentTarget.releasePointerCapture(event.pointerId)}
                      className={`pointer-events-auto inline-block w-[88%] max-w-[88%] whitespace-normal break-words touch-none cursor-grab select-none rounded-lg px-3 py-1 text-center leading-snug active:cursor-grabbing ${getSubtitleAnimationClass(animation)}`}
                      style={{
                        ...getSubtitleFontStyle(fontFamily),
                        color: textColor,
                        backgroundColor: bgColor,
                        fontSize: `${fontSize}px`,
                        fontWeight: isBold ? 700 : getSubtitleFontStyle(fontFamily).fontWeight,
                        textShadow: textOutlineStyle,
                        whiteSpace: 'normal',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {animation === 'type' ? (
                        <span style={{ color: highlightColor }}>{visibleText}</span>
                      ) : (
                        activeWords.slice(0, visibleWordCount).map((word, index) => (
                          <span
                            key={`${activeSubtitleIndex}-${index}`}
                            className={`inline-block ${
                              animation === 'highlight' && index === activeWordIndex
                                ? 'subtitle-highlight'
                                : animation === 'shake' && index === activeWordIndex
                                  ? 'subtitle-shake'
                                  : getSubtitleWordClass(animation)
                            }`}
                            style={{ color: index === activeWordIndex ? highlightColor : textColor }}
                          >
                            {word}{index < visibleWordCount - 1 ? ' ' : ''}
                          </span>
                        ))
                      )}
                      {activeSubtitle.translatedText && (
                        <span className="mt-0.5 block text-[0.78em] leading-snug" style={{ color: textColor }}>
                          {activeSubtitle.translatedText}
                        </span>
                      )}
                    </span>
                  </div>
                )}
                {plan === 'free' && isVideo && !showOriginal && (
                  <span className="absolute right-3 top-3 rounded-full border border-white/15 bg-black/45 px-2.5 py-1 text-[10px] font-bold tracking-wide text-white/75 backdrop-blur">
                    Laosub Ai
                  </span>
                )}
                {isVideo && (
                  <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex items-end justify-between gap-2">
                    <button
                      type="button"
                      aria-label="ກົດຄ້າງເພື່ອເບິ່ງພາບຕົ້ນສະບັບ"
                      aria-pressed={showOriginal}
                      onPointerDown={(event) => {
                        event.preventDefault();
                        event.currentTarget.setPointerCapture(event.pointerId);
                        setShowOriginal(true);
                      }}
                      onPointerUp={(event) => {
                        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                          event.currentTarget.releasePointerCapture(event.pointerId);
                        }
                        setShowOriginal(false);
                      }}
                      onPointerCancel={() => setShowOriginal(false)}
                      onPointerLeave={() => setShowOriginal(false)}
                      onKeyDown={(event) => {
                        if (event.key === ' ' || event.key === 'Enter') setShowOriginal(true);
                      }}
                      onKeyUp={() => setShowOriginal(false)}
                      onBlur={() => setShowOriginal(false)}
                      onContextMenu={(event) => event.preventDefault()}
                      className="pointer-events-auto rounded-full border border-white/20 bg-black/60 px-3 py-1.5 text-[10px] font-semibold text-white backdrop-blur touch-none"
                    >
                      ເບິ່ງຕົ້ນສະບັບ
                    </button>
                    <button
                      type="button"
                      aria-label={videoMuted ? 'ເປີດສຽງວິດີໂອ' : 'ປິດສຽງວິດີໂອ'}
                      aria-pressed={videoMuted}
                      onClick={() => setVideoMuted((muted) => !muted)}
                      className="pointer-events-auto grid h-8 w-8 place-items-center rounded-full border border-white/20 bg-black/60 text-sm text-white backdrop-blur"
                    >
                      {videoMuted ? '🔇' : '🔊'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <label className="cursor-pointer flex flex-col items-center text-center p-8 border-2 border-dashed border-slate-700 hover:border-indigo-500 rounded-xl w-full transition">
                <span className="text-4xl mb-3">🎬</span>
                <span className="font-medium text-slate-200">
                  ຄລິກເພື່ອເລືອກໄຟລ໌ວິດີໂອ ຫຼື ໄຟລ໌ສຽງ
                </span>
                <span className="text-xs text-slate-400 mt-1">
                  ຮອງຮັບ MP4, MOV, MP3, WAV • Free ສູງສຸດ 4.5 MB
                </span>
                <input
                  type="file"
                  accept="video/*,audio/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <SubtitleControls
            animation={animation}
            font={fontFamily}
            highlightColor={highlightColor}
            sound={sound}
            onAnimationChange={setAnimation}
            onFontChange={setFontFamily}
            onHighlightColorChange={setHighlightColor}
            onSoundChange={setSound}
          />

          <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <label htmlFor="translation-language" className="text-sm font-semibold text-slate-300">
              🌐 ພາສາແປເສີມ (ສະເພາະ Pro)
            </label>
            <select
              id="translation-language"
              value={targetLanguage}
              onChange={(event) => {
                const language = event.target.value as TranslationLanguage;
                if (language !== 'none' && plan !== 'pro') {
                  setUpgradePrompt('ການແປຊັບໄຕເຕິລ 2 ພາສາເປັນສິດທິສຳລັບແພັກເກດ Pro');
                  return;
                }
                setTargetLanguage(language);
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            >
              <option value="none">ປິດການແປ (ພາສາລາວຢ່າງດຽວ)</option>
              <option value="English">ພາສາອັງກິດ (English)</option>
              <option value="Chinese">ພາສາຈີນ (中文)</option>
              <option value="Thai">ພາສາໄທ (ไทย)</option>
              <option value="Vietnamese">ພາສາຫວຽດນາມ (Tiếng Việt)</option>
              <option value="Korean">ພາສາເກົາຫຼີ (한국어)</option>
            </select>
          </div>

          {mediaUrl && (
            <div className="flex gap-3">
              <label className="flex-1 text-center cursor-pointer bg-slate-800 hover:bg-slate-700 text-sm py-3 rounded-xl font-medium transition">
                ປ່ຽນໄຟລ໌ໃໝ່
                <input
                  type="file"
                  accept="video/*,audio/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              <button
                onClick={handleTranscribe}
                disabled={loading}
                className="flex-[2] bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white py-3 rounded-xl font-semibold transition cursor-pointer shadow-lg shadow-indigo-950"
              >
                {loading ? '⏳ ກຳລັງຖອດສຽງພາສາລາວ...' : '✨ ສ້າງຊັບໄຕເຕິລອັດຕະໂນມັດ'}
              </button>
            </div>
          )}

          {error && (
            <div className="bg-red-950/60 border border-red-800 text-red-200 text-sm p-3 rounded-xl">
              {error}
            </div>
          )}

          {/* แผงปรับแต่งสไตล์ซับแบบมืออาชีพ */}
          {subtitles.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
              <h3 className="text-sm font-semibold text-slate-300">
                🎨 ປັບແຕ່ງສະໄຕລ໌ຊັບໄຕເຕິລ
              </h3>

              {/* สไตล์สำเร็จรูป 1 คลิก */}
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">ຮູບແບບສຳເລັດຮູບ (Presets)</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => applyPreset('tiktok-white')}
                    className="bg-slate-950 hover:bg-slate-800 border border-slate-700 py-2 px-3 rounded-lg text-xs font-bold text-white cursor-pointer transition"
                    style={{ textShadow: '1px 1px 0 #000, -1px -1px 0 #000' }}
                  >
                    TikTok ຂອບດຳ
                  </button>
                  <button
                    onClick={() => applyPreset('tiktok-yellow')}
                    className="bg-slate-950 hover:bg-slate-800 border border-slate-700 py-2 px-3 rounded-lg text-xs font-bold text-yellow-400 cursor-pointer transition"
                    style={{ textShadow: '1px 1px 0 #000, -1px -1px 0 #000' }}
                  >
                    TikTok ເຫຼືອງເດັ່ນ
                  </button>
                  <button
                    onClick={() => applyPreset('box-dark')}
                    className="bg-black/80 hover:bg-black border border-slate-700 py-2 px-3 rounded-lg text-xs text-white cursor-pointer transition"
                  >
                    ກ່ອງພື້ນຫຼັງດຳ
                  </button>
                  <button
                    onClick={() => applyPreset('box-light')}
                    className="bg-white/95 hover:bg-white border border-slate-300 py-2 px-3 rounded-lg text-xs font-bold text-slate-900 cursor-pointer transition"
                  >
                    ກ່ອງພື້ນຫຼັງຂາວ
                  </button>
                </div>
              </div>

              {/* เลือกฟอนต์ภาษาลาว */}
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">ຟອນພາສາລາວ</label>
                <select
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                >
                  {SUBTITLE_FONTS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* ขนาดตัวอักษร */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>ຂະໜາດຕົວອັກສອນ</span>
                  <span>{fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={36}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>

              {/* ตำแหน่งสูง-ต่ำ */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>ຕຳແໜ່ງຊັບ (ລຸ່ມ - ເທິງ)</span>
                  <span>{bottomPosition}%</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={80}
                  value={bottomPosition}
                  onChange={(e) => setBottomPosition(Number(e.target.value))}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>

              {/* สีตัวอักษร + ปุ่มตัวหนา/ขอบดำ */}
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">ສີຕົວໜັງສື:</span>
                  {['#FFFFFF', '#FACC15', '#4ADE80', '#38BDF8', '#F472B6'].map((color) => (
                    <button
                      key={color}
                      onClick={() => setTextColor(color)}
                      className={`w-6 h-6 rounded-full border cursor-pointer transition ${
                        textColor === color ? 'border-white scale-110 ring-2 ring-indigo-500' : 'border-slate-600'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>

                <div className="flex gap-1.5">
                  <button
                    onClick={() => setIsBold(!isBold)}
                    className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                      isBold ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-slate-950 border-slate-700 text-slate-400'
                    }`}
                  >
                    B
                  </button>
                  <button
                    onClick={() => setHasOutline(!hasOutline)}
                    className={`px-2.5 py-1 rounded text-xs border cursor-pointer ${
                      hasOutline ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-slate-950 border-slate-700 text-slate-400'
                    }`}
                  >
                    ຂອບດຳ
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ฝั่งขวา: รายการข้อความซับไตเติล */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <h2 className="font-semibold text-lg">ຂໍ້ຄວາມຊັບໄຕເຕິລ ({subtitles.length})</h2>
            {subtitles.length > 0 && (
              <div className="flex gap-2">
                <button
                  onClick={handleDownloadSRT}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm px-3 py-2 rounded-lg font-medium transition cursor-pointer"
                >
                  📥 ດາວໂຫຼດ .SRT
                </button>
                <button
                  onClick={handleExportVideo}
                  disabled={exporting}
                  className="bg-violet-600 hover:bg-violet-500 disabled:bg-violet-900 text-white text-sm px-3 py-2 rounded-lg font-medium transition cursor-pointer"
                >
                  {exporting
                    ? '⏳ ກຳລັງສົ່ງອອກ...'
                    : `🎬 ດາວໂຫຼດວິດີໂອ ${plan === 'free' ? '720p • ມີລາຍນ້ຳ' : '1080p'}`}
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto max-h-[560px] space-y-3 mt-4 pr-1">
            {subtitles.length === 0 ? (
              <div className="text-center text-slate-500 py-24">
                <p className="text-base">ຍັງບໍ່ມີຂໍ້ຄວາມຊັບໄຕເຕິລ</p>
                <p className="text-xs mt-1">
                  ອັບໂຫຼດຄລິບວິດີໂອແລ້ວກົດປຸ່ມ &quot;ສ້າງຊັບໄຕເຕິລອັດຕະໂນມັດ&quot;
                </p>
              </div>
            ) : (
              subtitles.map((sub, index) => (
                <div
                  key={index}
                  className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs text-indigo-400 font-mono">
                    <span>
                      #{index + 1} • {sub.startTime} → {sub.endTime}
                    </span>
                    <button
                      onClick={() => {
                        if (videoRef.current) {
                          videoRef.current.currentTime = parseTimeToSeconds(sub.startTime);
                          videoRef.current.play();
                        }
                      }}
                      className="text-slate-400 hover:text-white underline cursor-pointer"
                    >
                      ▶ ຫຼິ້ນທ່ອນນີ້
                    </button>
                  </div>
                  <div className="space-y-2">
                    <label className="block space-y-1 text-xs text-slate-400">
                      <span>ພາສາລາວ</span>
                      <input
                        type="text"
                        value={sub.text}
                        onChange={(e) => handleTextEdit(index, 'text', e.target.value)}
                        style={getSubtitleFontStyle(fontFamily)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-base text-white outline-none focus:border-indigo-500"
                      />
                    </label>
                    <label className="block space-y-1 text-xs text-slate-400">
                      <span>ຄຳແປ{targetLanguage !== 'none' ? ` (${targetLanguage})` : ''}</span>
                      <input
                        type="text"
                        value={sub.translatedText ?? ''}
                        onChange={(e) => handleTextEdit(index, 'translatedText', e.target.value)}
                        placeholder="ຂໍ້ຄວາມຄຳແປ (ສະເພາະ Pro)"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                      />
                    </label>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-white/10 bg-[#0D0E12]/75">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-center sm:flex-row sm:px-6 sm:text-left">
          <p className="text-sm text-slate-400">© 2026 Laosub Ai • ພັດທະນາໂດຍ DSM</p>
          <nav aria-label="ຊ່ອງທາງຕິດຕໍ່" className="flex flex-wrap items-center justify-center gap-3">
            <a
              href="https://www.facebook.com/share/1FRhpNji1s/?mibextid=wwXIfr"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-slate-300 transition hover:border-blue-400/30 hover:bg-blue-500/10 hover:text-white"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-500/15 text-blue-300" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                  <path d="M13.5 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H7.3V13h2.8v8h3.4Z" />
                </svg>
              </span>
              Facebook: Dosem oudom
            </a>
            <a
              href="https://wa.me/8562091001205"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-slate-300 transition hover:border-emerald-400/30 hover:bg-emerald-500/10 hover:text-white"
            >
              <span aria-hidden="true">💬</span>
              WhatsApp: 020 9100 1205
            </a>
          </nav>
        </div>
      </footer>

      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleAuth}
            role="dialog"
            aria-modal="true"
            aria-labelledby="studio-auth-title"
            className="relative w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
          >
            <button
              type="button"
              aria-label="ປິດໜ້າຕ່າງ"
              onClick={() => setShowAuthModal(false)}
              className="absolute right-4 top-4 text-slate-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
            <h2 id="studio-auth-title" className="text-xl font-bold">
              {authIsRegister ? 'ສະໝັກສະມາຊິກ Laosub Ai' : 'ເຂົ້າສູ່ລະບົບ Laosub Ai'}
            </h2>
            {authNotice && <p role="status" className="text-sm text-indigo-200">{authNotice}</p>}
            <button
              type="button"
              onClick={() => void handleGoogleAuth()}
              disabled={authSubmitting}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-white/15 bg-white py-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-100 disabled:cursor-wait disabled:opacity-60"
            >
              <span className="text-lg font-black text-indigo-700">G</span>
              <span className="text-center">
                <span className="block">{authSubmitting ? 'ກຳລັງເຊື່ອມຕໍ່ Google...' : 'ເຂົ້າສູ່ລະບົບດ້ວຍ Google'}</span>
                <span className="block text-xs font-normal text-slate-500">Continue with Google</span>
              </span>
            </button>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="h-px flex-1 bg-slate-700" />
              ຫຼືໃຊ້ອີເມວ
              <span className="h-px flex-1 bg-slate-700" />
            </div>
            <label className="block space-y-1 text-sm text-slate-300">
              <span>ອີເມວ</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={authEmail}
                onChange={(event) => setAuthEmail(event.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block space-y-1 text-sm text-slate-300">
              <span>ລະຫັດຜ່ານ</span>
              <input
                type="password"
                required
                autoComplete={authIsRegister ? 'new-password' : 'current-password'}
                value={authPassword}
                onChange={(event) => setAuthPassword(event.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white outline-none focus:border-indigo-500"
              />
            </label>
            {authError && <p role="alert" className="text-sm text-red-300">{authError}</p>}
            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full rounded-xl bg-indigo-600 py-3 font-bold text-white transition hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
            >
              {authSubmitting ? 'ກຳລັງດຳເນີນການ...' : authIsRegister ? 'ສະໝັກສະມາຊິກ' : 'ເຂົ້າສູ່ລະບົບ'}
            </button>
            <p className="text-center text-sm text-slate-400">
              <button
                type="button"
                onClick={() => {
                  setAuthIsRegister((value) => !value);
                  setAuthError(null);
                  setAuthNotice(null);
                }}
                className="text-indigo-300 underline underline-offset-2 cursor-pointer"
              >
                {authIsRegister ? 'ມີບັນຊີແລ້ວ? ເຂົ້າສູ່ລະບົບ' : 'ຍັງບໍ່ມີບັນຊີ? ສະໝັກ'}
              </button>
            </p>
          </form>
        </div>
      )}

      {upgradePrompt && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="text-3xl">👑</div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-white">ອັບເກຣດເປັນ Pro</h3>
                <p className="text-sm text-slate-300 mt-2">{upgradePrompt}</p>
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button
                type="button"
                onClick={() => setUpgradePrompt(null)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer"
              >
                ໄວ້ທີຫຼັງ
              </button>
              <Link
                href="/#pricing"
                onClick={() => setUpgradePrompt(null)}
                className="flex flex-1 items-center justify-center rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-500"
              >
                ເບິ່ງແພັກເກດ
              </Link>
            </div>
          </div>
        </div>
      )}
      {showActivationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleActivation}
            role="dialog"
            aria-modal="true"
            aria-labelledby="activation-title"
            className="relative w-full max-w-md space-y-5 rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
          >
            <button
              type="button"
              aria-label="ປິດໜ້າຕ່າງ"
              onClick={() => setShowActivationModal(false)}
              className="absolute right-4 top-4 text-slate-400 transition hover:text-white cursor-pointer"
            >
              ✕
            </button>
            <div>
              <h2 id="activation-title" className="text-xl font-bold text-white">🔑 ໃສ່ລະຫັດອັບເກຣດ</h2>
              <p className="mt-2 text-sm text-slate-400">
                ບັນຊີ: {authUser?.email}. ກອກລະຫັດທີ່ໄດ້ຮັບຫຼັງຈາກຊຳລະເງິນ
              </p>
            </div>
            <div className="space-y-2">
              <label htmlFor="activation-code" className="text-sm font-medium text-slate-300">
                ລະຫັດເປີດໃຊ້
              </label>
              <input
                id="activation-code"
                type="text"
                value={activationCode}
                onChange={(event) => {
                  setActivationCode(event.target.value);
                  setActivationError(null);
                }}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="LAO-XXXX-XXXX"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 font-mono text-white outline-none transition focus:border-indigo-500"
              />
              {activationError && (
                <p role="alert" className="text-sm text-red-300">{activationError}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={activationSubmitting}
              className="w-full rounded-xl bg-indigo-600 py-3 font-bold text-white transition hover:bg-indigo-500 cursor-pointer"
            >
              {activationSubmitting ? 'ກຳລັງກວດສອບ...' : 'ເປີດໃຊ້ລະຫັດ'}
            </button>
            <p className="text-center text-sm text-slate-400">
              ຍັງບໍ່ມີລະຫັດ?{' '}
              <Link
                href="/#pricing"
                onClick={() => setShowActivationModal(false)}
                className="font-semibold text-indigo-300 underline underline-offset-2 hover:text-indigo-200"
              >
                ເບິ່ງແພັກເກດ ແລະ QR Code
              </Link>
            </p>
          </form>
        </div>
      )}
      </div>
    </div>
  );
}