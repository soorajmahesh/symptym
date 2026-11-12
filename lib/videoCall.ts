import type { RealtimeChannel } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { mediaDevices, MediaStream, RTCIceCandidate, RTCPeerConnection, RTCSessionDescription } from 'react-native-webrtc';
import { supabase } from './supabase';

// A peer-to-peer video call between the patient and the doctor. Audio and
// video go directly between the two phones (encrypted by WebRTC); Supabase
// only relays the short setup messages, on a private channel that just this
// visit's patient and doctor can join (supabase/migrations/0005_visits.sql).
//
// The doctor places the call: whenever the patient's phone says it's ready, the
// doctor's phone sends a fresh offer, so either side can join first or rejoin.
//
// Only STUN is configured, which connects most home and mobile networks. Some
// strict networks need a TURN relay; add it to ICE_SERVERS when that comes up.

const ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

export type CallRole = 'patient' | 'doctor';
export type CallState = 'starting' | 'waiting' | 'connecting' | 'connected' | 'reconnecting' | 'ended' | 'failed';

type Signal =
  | { type: 'ready'; from: CallRole }
  | { type: 'offer' | 'answer'; sdp: string }
  | { type: 'ice'; candidate: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null } }
  | { type: 'camera'; on: boolean }
  | { type: 'bye' };

/** Camera and microphone; audio only when there's no camera (the iOS Simulator). */
async function openMedia() {
  try {
    return await mediaDevices.getUserMedia({ audio: true, video: { facingMode: 'user', width: 640, height: 480, frameRate: 24 } });
  } catch (err) {
    console.log('[call] no camera, audio only', err);
    return await mediaDevices.getUserMedia({ audio: true, video: false });
  }
}

export function useVideoCall(consultId: string, role: CallRole) {
  const [state, setState] = useState<CallState>('starting');
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [peerCameraOn, setPeerCameraOn] = useState(true);

  const pc = useRef<RTCPeerConnection | null>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const media = useRef<MediaStream | null>(null);
  const pendingIce = useRef<Signal[]>([]);
  const cameraOnRef = useRef(true);
  const closed = useRef(false);

  const send = useCallback((msg: Signal) => {
    channel.current?.send({ type: 'broadcast', event: 'signal', payload: msg });
  }, []);

  /** A new connection for each offer, so a rejoin starts clean. */
  const newPeer = useCallback(() => {
    pc.current?.close();
    pendingIce.current = [];
    const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    media.current?.getTracks().forEach(t => peer.addTrack(t, media.current!));
    peer.addEventListener('icecandidate', e => {
      if (e.candidate) send({ type: 'ice', candidate: { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid ?? null, sdpMLineIndex: e.candidate.sdpMLineIndex ?? null } });
    });
    peer.addEventListener('track', e => {
      if (e.streams[0]) setRemote(e.streams[0]);
    });
    peer.addEventListener('connectionstatechange', () => {
      if (closed.current || pc.current !== peer) return;
      const s = peer.connectionState;
      if (s === 'connected') {
        setState('connected');
        send({ type: 'camera', on: cameraOnRef.current });
      } else if (s === 'disconnected') setState('reconnecting');
      else if (s === 'failed') setState('failed');
    });
    pc.current = peer;
    return peer;
  }, [send]);

  const addIce = useCallback(async (msg: Extract<Signal, { type: 'ice' }>) => {
    const peer = pc.current;
    if (!peer?.remoteDescription) {
      pendingIce.current.push(msg);
      return;
    }
    await peer.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(err => console.log('[call] ice candidate', err));
  }, []);

  const flushIce = useCallback(async () => {
    const queued = pendingIce.current.splice(0);
    for (const m of queued) if (m.type === 'ice') await addIce(m);
  }, [addIce]);

  const onSignal = useCallback(
    async (msg: Signal) => {
      if (closed.current) return;
      try {
        if (msg.type === 'ready') {
          if (role === 'doctor' && msg.from === 'patient') {
            setState(s => (s === 'connected' ? 'reconnecting' : 'connecting'));
            const peer = newPeer();
            const offer = await peer.createOffer({});
            await peer.setLocalDescription(offer);
            send({ type: 'offer', sdp: offer.sdp });
          } else if (role === 'patient' && msg.from === 'doctor') {
            // The doctor joined after us: say we're here so they call.
            send({ type: 'ready', from: 'patient' });
          }
        } else if (msg.type === 'offer' && role === 'patient') {
          setState(s => (s === 'connected' ? 'reconnecting' : 'connecting'));
          const peer = newPeer();
          await peer.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: msg.sdp }));
          await flushIce();
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          send({ type: 'answer', sdp: answer.sdp });
        } else if (msg.type === 'answer' && role === 'doctor') {
          await pc.current?.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: msg.sdp }));
          await flushIce();
        } else if (msg.type === 'ice') {
          await addIce(msg);
        } else if (msg.type === 'camera') {
          setPeerCameraOn(msg.on);
        } else if (msg.type === 'bye') {
          pc.current?.close();
          pc.current = null;
          setRemote(null);
          setState('waiting');
        }
      } catch (err) {
        console.log(`[call] ${msg.type} failed`, err);
      }
    },
    [role, newPeer, send, addIce, flushIce],
  );

  useEffect(() => {
    closed.current = false;
    let cancelled = false;
    (async () => {
      try {
        const stream = await openMedia();
        if (cancelled) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        media.current = stream;
        setLocal(stream);
        await supabase.realtime.setAuth();
        const ch = supabase.channel(`visit:${consultId}`, { config: { private: true, broadcast: { self: false } } });
        ch.on('broadcast', { event: 'signal' }, ({ payload }) => onSignal(payload as Signal));
        ch.subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            setState(s => (s === 'starting' ? 'waiting' : s));
            send({ type: 'ready', from: role });
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            console.log('[call] channel', status, err);
            setState('failed');
          }
        });
        channel.current = ch;
      } catch (err) {
        console.log('[call] could not start', err);
        setState('failed');
      }
    })();
    return () => {
      cancelled = true;
      closed.current = true;
      send({ type: 'bye' });
      pc.current?.close();
      pc.current = null;
      if (channel.current) supabase.removeChannel(channel.current);
      channel.current = null;
      media.current?.getTracks().forEach(t => t.stop());
      media.current?.release();
      media.current = null;
    };
  }, [consultId, role, onSignal, send]);

  const toggleMute = useCallback(() => {
    setMuted(m => {
      media.current?.getAudioTracks().forEach(t => (t.enabled = m));
      return !m;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    setCameraOn(on => {
      media.current?.getVideoTracks().forEach(t => (t.enabled = !on));
      cameraOnRef.current = !on;
      send({ type: 'camera', on: !on });
      return !on;
    });
  }, [send]);

  const hangUp = useCallback(() => {
    send({ type: 'bye' });
    closed.current = true;
    pc.current?.close();
    pc.current = null;
    setState('ended');
  }, [send]);

  const hasVideo = Boolean(local?.getVideoTracks().length);
  return { state, local, remote, muted, cameraOn: cameraOn && hasVideo, hasCamera: hasVideo, peerCameraOn, toggleMute, toggleCamera, hangUp };
}

/** "04:12" since the call connected. */
export function useCallClock(state: CallState) {
  const [seconds, setSeconds] = useState(0);
  const live = state === 'connected' || state === 'reconnecting';
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setSeconds(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [live]);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
