// The microphone button and the strip above the composer that shows what it is doing.
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Spin } from 'antd';
import { Mic, Pause, Play, Square, X } from 'lucide-react';
import { formatElapsed } from './draft';
import { MAX_RECORDING_MS } from './session';
import type { VoiceDictation } from './useVoiceDictation';
import VoiceWaveform from './VoiceWaveform';
import './voice.css';

export function VoiceButton({ voice }: { voice: VoiceDictation }) {
  if (!voice.enabled) return null;
  return (
    <Button
      className="voice__mic"
      icon={<Mic size={18} />}
      aria-label="Nhập bằng giọng nói"
      title="Nhập bằng giọng nói"
      disabled={voice.busy}
      onClick={voice.start}
    />
  );
}

function Elapsed({ voice }: { voice: VoiceDictation }) {
  const [ms, setMs] = useState(() => voice.session.elapsedMs());
  useEffect(() => {
    const timer = window.setInterval(() => setMs(voice.session.elapsedMs()), 250);
    return () => window.clearInterval(timer);
  }, [voice.session]);
  return (
    <span role="timer" className="voice__time">
      {formatElapsed(ms)} / {formatElapsed(MAX_RECORDING_MS)}
    </span>
  );
}

const WORKING = {
  requesting: 'Đang xin quyền dùng micrô…',
  finalizing: 'Đang kết thúc bản ghi…',
  processing: 'Đang xử lý âm thanh…',
  recognizing: 'Đang nhận dạng giọng nói…',
} as const;

function Result({ voice }: { voice: VoiceDictation }) {
  const [original, setOriginal] = useState(false);
  const [stuck, setStuck] = useState(false);
  const outcome = voice.outcome;
  if (!outcome) return null;
  const check = outcome.warnings.includes('possible_self_correction');
  const swap = (shown: 'cleaned' | 'raw' | 'none') => setStuck(voice.replace(shown) === false);
  return (
    <Alert
      type={voice.notFit || check ? 'warning' : 'success'}
      showIcon
      closable={{ onClose: voice.close, 'aria-label': 'Đóng thông báo giọng nói' }}
      title={
        voice.notFit
          ? 'Tin nhắn quá dài để chèn thêm. Nội dung nhận dạng ở bên dưới.'
          : check
            ? 'Có vẻ bạn đã tự sửa lời khi nói. Hãy đọc lại trước khi gửi.'
            : 'Đã chèn vào ô soạn tin. Hãy đọc lại trước khi gửi.'
      }
      description={
        <>
          {voice.notFit && <p className="voice__text">{outcome.cleanedTranscript}</p>}
          {outcome.cleanupApplied && (
            <Button type="link" size="small" aria-expanded={original} onClick={() => setOriginal(!original)}>
              {original ? 'Ẩn bản gốc' : 'Xem bản gốc (đã lược từ đệm)'}
            </Button>
          )}
          {outcome.cleanupApplied && outcome.shown !== 'none' && (
            <Button type="link" size="small" onClick={() => swap(outcome.shown === 'raw' ? 'cleaned' : 'raw')}>
              {outcome.shown === 'raw' ? 'Dùng bản đã lược' : 'Dùng bản gốc'}
            </Button>
          )}
          {outcome.shown !== 'none' && (
            <Button
              type="link"
              size="small"
              danger
              onClick={() => {
                if (voice.replace('none')) voice.close();
                else setStuck(true);
              }}
            >
              Bỏ đoạn vừa đọc
            </Button>
          )}
          {original && <p className="voice__text">{outcome.rawTranscript}</p>}
          {stuck && <p role="alert">Đoạn này đã được sửa, hãy chỉnh trực tiếp trong ô soạn tin.</p>}
        </>
      }
    />
  );
}

export default function VoiceStrip({ voice }: { voice: VoiceDictation }) {
  const { state, session, busy } = voice;
  const stop = useRef<HTMLButtonElement>(null);
  // Once, when recording begins: not on every resume.
  const starting = state.phase === 'requesting';
  useEffect(() => {
    if (!starting) stop.current?.focus();
  }, [starting]);

  const recording = state.phase === 'recording' || state.phase === 'paused';
  const working = state.phase in WORKING ? WORKING[state.phase as keyof typeof WORKING] : '';
  return (
    <div className="voice">
      {/* Announced to screen readers on every change of state; the clock is not. */}
      <span role="status" className="voice__sr">
        {working || (state.phase === 'recording' ? 'Đang ghi âm' : state.phase === 'paused' ? 'Đã tạm dừng' : state.phase === 'cancelled' ? 'Đã hủy bản ghi' : '')}
      </span>
      {state.notice && busy && <p className="voice__notice">{state.notice}</p>}
      {recording && (
        <div className="voice__bar">
          <span className={state.phase === 'paused' ? 'voice__dot voice__dot--paused' : 'voice__dot'} aria-hidden="true" />
          <strong aria-hidden="true">{state.phase === 'paused' ? 'Tạm dừng' : 'Đang ghi âm'}</strong>
          <Elapsed voice={voice} />
          <VoiceWaveform stream={session.source as MediaStream | undefined} paused={state.phase === 'paused'} />
          <span className="voice__actions">
            {state.phase === 'paused' ? (
              <Button icon={<Play size={16} />} onClick={() => session.resume()}>Tiếp tục</Button>
            ) : (
              <Button icon={<Pause size={16} />} onClick={() => session.pause()}>Tạm dừng</Button>
            )}
            <Button ref={stop} type="primary" danger icon={<Square size={16} />} onClick={() => void session.stop()}>
              Xong
            </Button>
            <Button type="text" icon={<X size={16} />} onClick={voice.cancel}>Hủy</Button>
          </span>
        </div>
      )}
      {working && (
        <div className="voice__bar">
          <Spin size="small" />
          <span aria-hidden="true">{working}</span>
          <span className="voice__actions">
            <Button type="text" icon={<X size={16} />} onClick={voice.cancel}>Hủy</Button>
          </span>
        </div>
      )}
      {state.phase === 'error' && state.failure && (
        <Alert
          type="warning"
          showIcon
          title={state.failure.message}
          action={
            <>
              {state.failure.retryable && <Button size="small" onClick={() => void session.retry()}>Thử lại</Button>}{' '}
              <Button size="small" type="text" onClick={voice.close}>Đóng</Button>
            </>
          }
        />
      )}
      {state.phase === 'completed' && <Result voice={voice} />}
    </div>
  );
}
