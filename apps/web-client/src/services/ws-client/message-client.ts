import { io } from 'socket.io-client';
import { ref } from 'vue';
import { createGlobalState } from '@vueuse/core';
import { ensureAuthenticated } from '@/services/auth-session';
import { Subject } from 'rxjs';

export const RECONNECT_DELAY_MS = 5000;
export const RECONNECT_ATTEMPTS = 5;
const SERVER_DISCONNECT = 'io server disconnect';
const SETTLE_MS = 1000;

export const useMessageSocketClient = createGlobalState(
  () => {
    const _connected = ref(false);
    const messageObservable = new Subject();
    const socket = io('/message');

    let reconnectAttempts = 0;
    let reconnecting: Promise<void> | null = null;

    const reconnect = () => {
      if (!reconnecting) {
        reconnecting = (async () => {
          while (reconnectAttempts < RECONNECT_ATTEMPTS) {
            reconnectAttempts += 1;
            await new Promise(resolve => setTimeout(resolve, RECONNECT_DELAY_MS));
            if (!(await ensureAuthenticated())) {
              return;
            }
            socket.connect();
            await new Promise(resolve => setTimeout(resolve, SETTLE_MS));
            if (_connected.value) {
              return;
            }
          }
        })().finally(() => {
          reconnecting = null;
        });
      }
      return reconnecting;
    };

    socket.on('connect', () => {
      reconnectAttempts = 0;
      _connected.value = true;
    });

    socket.on('disconnect', reason => {
      _connected.value = false;
      if (reason === SERVER_DISCONNECT) {
        void reconnect();
      }
    });

    socket.on('message', (data, cb) => {
      cb({ wid: data.wid });
      messageObservable.next(data);
    });

    const joinRoom = (roomId:string) => {
      socket.emit('join-room', { roomId });
    };

    const leaveRoom = (roomId:string) => {
      socket.emit('leave-room', { roomId });
    };

    return {
      connected: _connected,
      messageObservable,
      joinRoom,
      leaveRoom
    };
  }
);
