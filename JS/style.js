/**
 * 기계식 3D 플립 시계 엔진
 */
class MechanicalFlipClock {
    constructor() {
        // 상태 관리 (localStorage로 사용자 설정 유지)
        this.is24Hour = localStorage.getItem('flipClock_is24Hour') !== 'false';
        this.showSeconds = localStorage.getItem('flipClock_showSeconds') !== 'false';
        this.mode = 'clock'; // 'clock' | 'timer'

        // 타이머 상태 관리 (시계 모드 전환 시에도 백그라운드에서 정확히 동작)
        this.timerDefaultSeconds = 300; // 기본값 5분
        this.timerRemainingSeconds = 300;
        this.timerEndTime = null;
        this.timerRunning = false;
        this.timerFinished = false;
        this.timerInterval = null;

        // Web Audio API 알람 신디사이저
        this.audioCtx = null;
        this.alarmSoundInterval = null;

        // 한국어 요일 배열
        this.weekdays = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

        // DOM 요소 캐싱
        this.els = {
            container: document.getElementById('clock-container'),
            clockDateSection: document.getElementById('clock-date-section'),
            timerTopSection: document.getElementById('timer-top-section'),
            timerConfigPanel: document.getElementById('timer-config-panel'),
            timerStatusBadge: document.getElementById('timer-status-badge'),
            timerActionSection: document.getElementById('timer-action-section'),
            year: document.getElementById('flip-year'),
            month: document.getElementById('flip-month'),
            day: document.getElementById('flip-day'),
            weekday: document.getElementById('flip-weekday'),
            hour: document.getElementById('flip-hour'),
            minute: document.getElementById('flip-minute'),
            second: document.getElementById('flip-second'),
            ampm: document.getElementById('ampm-indicator'),
            secWrapper: document.getElementById('sec-wrapper'),
            secColon: document.getElementById('sec-colon'),
            controlBar: document.getElementById('control-bar'),
            btnMode: document.getElementById('btn-mode'),
            labelMode: document.getElementById('label-mode'),
            iconModeTimer: document.getElementById('icon-mode-timer'),
            iconModeClock: document.getElementById('icon-mode-clock'),
            modeRunningDot: document.getElementById('mode-running-dot'),
            btnFormat: document.getElementById('btn-format'),
            labelFormat: document.getElementById('label-format'),
            dividerSeconds: document.getElementById('divider-seconds'),
            btnSeconds: document.getElementById('btn-seconds'),
            labelSeconds: document.getElementById('label-seconds'),
            btnFullscreen: document.getElementById('btn-fullscreen'),
            labelFullscreen: document.getElementById('label-fullscreen'),
            iconFsEnter: document.getElementById('icon-fs-enter'),
            iconFsExit: document.getElementById('icon-fs-exit'),
            // 타이머 컨트롤 요소
            inputHour: document.getElementById('input-timer-hour'),
            inputMinute: document.getElementById('input-timer-minute'),
            inputSecond: document.getElementById('input-timer-second'),
            btnTimerToggle: document.getElementById('btn-timer-toggle'),
            labelTimerToggle: document.getElementById('label-timer-toggle'),
            iconTimerPlay: document.getElementById('icon-timer-play'),
            iconTimerPause: document.getElementById('icon-timer-pause'),
            btnTimerReset: document.getElementById('btn-timer-reset'),
            btnTimerDismiss: document.getElementById('btn-timer-dismiss')
        };

        this.hideTimer = null;
        this.initCards();
        this.syncInputsFromSeconds(this.timerDefaultSeconds);
        this.applySettingsUI();
        this.bindEvents();
        this.startTicking();
    }

    /**
     * 모든 플립 카드의 초기 DOM 구조 생성
     */
    initCards() {
        const now = new Date();
        const data = this.getFormattedTimeData(now);

        const initialMap = [
            [this.els.year, data.year],
            [this.els.month, data.month],
            [this.els.day, data.day],
            [this.els.weekday, data.weekday],
            [this.els.hour, data.hour],
            [this.els.minute, data.minute],
            [this.els.second, data.second]
        ];

        initialMap.forEach(([el, val]) => {
            el.dataset.value = val;
            el.innerHTML = `
                        <div class="card-face top-face static-top"><span>${val}</span></div>
                        <div class="card-face bottom-face static-bottom"><span>${val}</span></div>
                        <div class="hinge-line"></div>
                    `;
        });
    }

    /**
     * Date 객체를 포맷팅된 문자열 객체로 변환
     */
    getFormattedTimeData(date) {
        const year = String(date.getFullYear());
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const weekday = this.weekdays[date.getDay()];

        let rawHour = date.getHours();
        const ampm = rawHour >= 12 ? 'PM' : 'AM';
        let displayHour = rawHour;

        if (!this.is24Hour) {
            displayHour = rawHour % 12;
            if (displayHour === 0) displayHour = 12;
        }

        const hour = String(displayHour).padStart(2, '0');
        const minute = String(date.getMinutes()).padStart(2, '0');
        const second = String(date.getSeconds()).padStart(2, '0');

        return { year, month, day, weekday, hour, minute, second, ampm };
    }

    /**
     * 특정 플립 카드의 값을 새 값으로 3D 플립 전환
     */
    flipTo(el, newValue) {
        const currentValue = el.dataset.value;
        if (currentValue === newValue) return;

        el.dataset.value = newValue;

        const staticTop = el.querySelector('.static-top span');
        const staticBottom = el.querySelector('.static-bottom span');

        // 이전 애니메이션 레이어 정리
        el.querySelectorAll('.flip-top-leaf, .flip-bottom-leaf').forEach(node => node.remove());

        // 1. 상단 정적 카드는 미리 새 값으로 교체 (떨어지는 윗면 뒤에서 보일 면)
        staticTop.textContent = newValue;

        // 2. 떨어질 상단 플립 카드 (기존 값)
        const flipTop = document.createElement('div');
        flipTop.className = 'card-face top-face flip-top-leaf';
        flipTop.innerHTML = `<span>${currentValue}</span>`;

        // 3. 나타날 하단 플립 카드 (새 값)
        const flipBottom = document.createElement('div');
        flipBottom.className = 'card-face bottom-face flip-bottom-leaf';
        flipBottom.innerHTML = `<span>${newValue}</span>`;

        el.appendChild(flipTop);
        el.appendChild(flipBottom);

        // 애니메이션 종료 후 정적 하단 카드 업데이트 및 임시 레이어 제거
        flipBottom.addEventListener('animationend', () => {
            staticBottom.textContent = newValue;
            flipTop.remove();
            flipBottom.remove();
        }, { once: true });
    }

    /**
     * 매 프레임/초마다 시간 동기화 (시계 모드일 때만 대형 플립 카드 갱신)
     */
    updateClock() {
        if (this.mode !== 'clock') return;

        const now = new Date();
        const data = this.getFormattedTimeData(now);

        this.flipTo(this.els.year, data.year);
        this.flipTo(this.els.month, data.month);
        this.flipTo(this.els.day, data.day);
        this.flipTo(this.els.weekday, data.weekday);
        this.flipTo(this.els.hour, data.hour);
        this.flipTo(this.els.minute, data.minute);
        this.flipTo(this.els.second, data.second);

        // AM/PM 표시 업데이트
        if (this.is24Hour) {
            this.els.ampm.classList.add('hidden');
        } else {
            this.els.ampm.textContent = data.ampm;
            this.els.ampm.classList.remove('hidden');
        }
    }

    /**
     * 대형 플립 카드에 타이머 남은 시간(시, 분, 초) 즉시 반영
     */
    updateTimerDisplay() {
        if (this.mode !== 'timer') return;

        const total = Math.max(0, this.timerRemainingSeconds);
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;

        this.flipTo(this.els.hour, String(h).padStart(2, '0'));
        this.flipTo(this.els.minute, String(m).padStart(2, '0'));
        this.flipTo(this.els.second, String(s).padStart(2, '0'));
    }

    /**
     * 총 초(seconds) 값을 시/분/초 입력 필드에 동기화
     */
    syncInputsFromSeconds(totalSeconds) {
        const total = Math.max(0, Math.min(359999, totalSeconds));
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        this.els.inputHour.value = String(h).padStart(2, '0');
        this.els.inputMinute.value = String(m).padStart(2, '0');
        this.els.inputSecond.value = String(s).padStart(2, '0');
    }

    /**
     * 입력 필드에서 총 초(seconds) 값 읽기
     */
    getSecondsFromInputs() {
        const h = Math.max(0, Math.min(99, parseInt(this.els.inputHour.value, 10) || 0));
        const m = Math.max(0, Math.min(59, parseInt(this.els.inputMinute.value, 10) || 0));
        const s = Math.max(0, Math.min(59, parseInt(this.els.inputSecond.value, 10) || 0));
        return h * 3600 + m * 60 + s;
    }

    /**
     * 시계 <-> 타이머 모드 전환
     */
    switchMode(newMode) {
        this.mode = newMode;
        this.applySettingsUI();
        this.resetHideTimer();
    }

    /**
     * 타이머 시작 / 일시정지 토글
     */
    toggleTimer() {
        if (this.timerFinished) {
            this.dismissAlarm();
            return;
        }

        // 오디오 컨텍스트는 사용자 클릭 제스처에서 초기화해야 브라우저에서 허용됨
        this.ensureAudioContext();

        if (this.timerRunning) {
            this.pauseTimer();
        } else {
            this.startTimer();
        }
    }

    /**
     * 타이머 시작 (백그라운드 전환 시에도 오차가 없도록 목표 시각 기준 계산)
     */
    startTimer() {
        if (this.timerRemainingSeconds <= 0) {
            const inputSecs = this.getSecondsFromInputs();
            if (inputSecs <= 0) return;
            this.timerDefaultSeconds = inputSecs;
            this.timerRemainingSeconds = inputSecs;
        }

        this.timerFinished = false;
        this.timerRunning = true;
        this.timerEndTime = Date.now() + this.timerRemainingSeconds * 1000;

        clearInterval(this.timerInterval);
        this.timerInterval = setInterval(() => {
            const left = Math.ceil((this.timerEndTime - Date.now()) / 1000);
            if (left <= 0) {
                this.timerRemainingSeconds = 0;
                this.updateTimerDisplay();
                this.onTimerComplete();
            } else if (left !== this.timerRemainingSeconds) {
                this.timerRemainingSeconds = left;
                this.updateTimerDisplay();
            }
        }, 150);

        this.updateTimerUI();
        this.resetHideTimer();
    }

    /**
     * 타이머 일시정지
     */
    pauseTimer() {
        if (!this.timerRunning) return;
        this.timerRunning = false;
        clearInterval(this.timerInterval);
        this.timerInterval = null;
        this.timerRemainingSeconds = Math.max(0, Math.ceil((this.timerEndTime - Date.now()) / 1000));
        this.timerEndTime = null;
        this.updateTimerUI();
        this.resetHideTimer();
    }

    /**
     * 타이머 초기화(리셋)
     */
    resetTimer() {
        this.dismissAlarm(false);
        this.timerRunning = false;
        clearInterval(this.timerInterval);
        this.timerInterval = null;
        this.timerEndTime = null;
        this.timerRemainingSeconds = this.timerDefaultSeconds;
        this.syncInputsFromSeconds(this.timerDefaultSeconds);
        this.updateTimerUI();
        this.updateTimerDisplay();
        this.resetHideTimer();
    }

    /**
     * 프리셋 또는 직접 설정으로 타이머 시간 적용
     */
    setTimerDuration(seconds) {
        this.dismissAlarm(false);
        if (this.timerRunning) {
            this.pauseTimer();
        }
        const clamped = Math.max(0, Math.min(359999, seconds));
        this.timerDefaultSeconds = clamped;
        this.timerRemainingSeconds = clamped;
        this.syncInputsFromSeconds(clamped);
        this.updateTimerDisplay();
        this.updateTimerUI();
    }

    /**
     * 타이머 완료(00:00:00) 시 시각적 + 청각적 알림 실행
     */
    onTimerComplete() {
        this.timerRunning = false;
        this.timerFinished = true;
        clearInterval(this.timerInterval);
        this.timerInterval = null;
        this.timerEndTime = null;

        // 시계 모드에 있었다면 타이머 완료 알림을 볼 수 있게 자동 전환
        if (this.mode !== 'timer') {
            this.switchMode('timer');
        }

        document.body.classList.add('timer-alarm-active');
        this.updateTimerUI();
        this.startAlarmSound();
        this.resetHideTimer();
    }

    /**
     * 알림 끄기 / 확인
     */
    dismissAlarm(shouldResetDisplay = true) {
        this.timerFinished = false;
        document.body.classList.remove('timer-alarm-active');
        this.stopAlarmSound();
        if (shouldResetDisplay) {
            this.timerRemainingSeconds = this.timerDefaultSeconds;
            this.updateTimerDisplay();
        }
        this.updateTimerUI();
    }

    /**
     * Web Audio API 초기화
     */
    ensureAudioContext() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this.audioCtx) {
            this.audioCtx = new AudioCtx();
        }
        if (this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(() => { });
        }
    }

    /**
     * 은은한 차임벨 형태의 완료 알람음 반복 재생
     */
    startAlarmSound() {
        this.stopAlarmSound();
        const playChime = () => {
            this.ensureAudioContext();
            if (!this.audioCtx) return;
            const now = this.audioCtx.currentTime;
            // 부드러운 2화음 차임 (A5 -> E6)
            const freqs = [880, 1318.5];
            freqs.forEach((freq, idx) => {
                const osc = this.audioCtx.createOscillator();
                const gain = this.audioCtx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + idx * 0.18);

                gain.gain.setValueAtTime(0.001, now + idx * 0.18);
                gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.18 + 0.04);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.18 + 0.9);

                osc.connect(gain);
                gain.connect(this.audioCtx.destination);
                osc.start(now + idx * 0.18);
                osc.stop(now + idx * 0.18 + 0.95);
            });
        };

        playChime();
        this.alarmSoundInterval = setInterval(playChime, 1600);
    }

    stopAlarmSound() {
        if (this.alarmSoundInterval) {
            clearInterval(this.alarmSoundInterval);
            this.alarmSoundInterval = null;
        }
    }

    /**
     * 타이머 관련 버튼 및 상태 배지 UI 업데이트
     */
    updateTimerUI() {
        // 시계 모드일 때 타이머가 백그라운드에서 실행 중이면 빨간 점 표시
        const showDot = this.mode === 'clock' && this.timerRunning;
        this.els.modeRunningDot.classList.toggle('hidden', !showDot);

        if (this.timerFinished) {
            this.els.timerStatusBadge.textContent = '시간 종료!';
            this.els.timerStatusBadge.className = 'text-xs sm:text-sm text-white font-bold animate-pulse';
            this.els.btnTimerToggle.classList.add('hidden');
            this.els.btnTimerReset.classList.add('hidden');
            this.els.btnTimerDismiss.classList.remove('hidden');
            this.els.btnTimerDismiss.classList.add('flex');
            this.els.timerConfigPanel.classList.remove('opacity-40', 'pointer-events-none');
        } else {
            this.els.btnTimerDismiss.classList.add('hidden');
            this.els.btnTimerDismiss.classList.remove('flex');
            this.els.btnTimerToggle.classList.remove('hidden');
            this.els.btnTimerReset.classList.remove('hidden');

            if (this.timerRunning) {
                this.els.timerStatusBadge.textContent = '카운트다운 진행 중';
                this.els.timerStatusBadge.className = 'text-xs sm:text-sm text-zinc-200 font-medium';
                this.els.labelTimerToggle.textContent = '일시정지';
                this.els.iconTimerPlay.classList.add('hidden');
                this.els.iconTimerPause.classList.remove('hidden');
                this.els.timerConfigPanel.classList.add('opacity-40', 'pointer-events-none');
            } else {
                const isPaused = this.timerRemainingSeconds < this.timerDefaultSeconds && this.timerRemainingSeconds > 0;
                this.els.timerStatusBadge.textContent = isPaused ? '일시정지됨' : '대기 중';
                this.els.timerStatusBadge.className = 'text-xs sm:text-sm text-zinc-400 font-medium';
                this.els.labelTimerToggle.textContent = isPaused ? '계속' : '시작';
                this.els.iconTimerPlay.classList.remove('hidden');
                this.els.iconTimerPause.classList.add('hidden');
                this.els.timerConfigPanel.classList.remove('opacity-40', 'pointer-events-none');
            }
        }
    }

    /**
     * 정확한 초 정각(ms = 0)에 맞춘 타이머 루프
     */
    startTicking() {
        const tick = () => {
            this.updateClock();
            const now = new Date();
            const delay = 1000 - now.getMilliseconds();
            setTimeout(tick, delay);
        };
        tick();
    }

    /**
     * 사용자 설정 및 모드 UI 반영
     */
    applySettingsUI() {
        const isTimer = this.mode === 'timer';

        // 모드 전환 버튼 라벨 및 아이콘 업데이트
        this.els.labelMode.textContent = isTimer ? '시계로' : '타이머';
        this.els.iconModeTimer.classList.toggle('hidden', isTimer);
        this.els.iconModeClock.classList.toggle('hidden', !isTimer);

        // 상단 및 하단 섹션 토글
        this.els.clockDateSection.classList.toggle('hidden', isTimer);
        this.els.timerTopSection.classList.toggle('hidden', !isTimer);
        this.els.timerTopSection.classList.toggle('flex', isTimer);
        this.els.timerActionSection.classList.toggle('hidden', !isTimer);
        this.els.timerActionSection.classList.toggle('flex', isTimer);

        // 시계 전용 컨트롤 버튼 토글
        this.els.btnFormat.classList.toggle('hidden', isTimer);
        this.els.dividerSeconds.classList.toggle('hidden', isTimer);
        this.els.btnSeconds.classList.toggle('hidden', isTimer);

        // 12h / 24h UI
        this.els.labelFormat.textContent = this.is24Hour ? '24시간제' : '12시간제';

        // 초 표시 여부 UI (타이머 모드에서는 항상 시:분:초 3열 표시)
        if (isTimer) {
            this.els.ampm.classList.add('hidden');
            this.els.secWrapper.classList.remove('hidden');
            this.els.secColon.classList.remove('hidden');
            this.els.container.classList.add('has-seconds');
            this.updateTimerDisplay();
        } else {
            if (this.showSeconds) {
                this.els.labelSeconds.textContent = '초 표시 ON';
                this.els.secWrapper.classList.remove('hidden');
                this.els.secColon.classList.remove('hidden');
                this.els.container.classList.add('has-seconds');
            } else {
                this.els.labelSeconds.textContent = '초 표시 OFF';
                this.els.secWrapper.classList.add('hidden');
                this.els.secColon.classList.add('hidden');
                this.els.container.classList.remove('has-seconds');
            }
            this.updateClock();
        }

        this.updateTimerUI();
    }

    /**
     * 컨트롤 바 자동 숨김 관리 (타이머 설정/일시정지/알람 중에는 유지)
     */
    resetHideTimer() {
        this.els.controlBar.classList.remove('hidden-ui');
        document.body.style.cursor = 'default';

        clearTimeout(this.hideTimer);

        // 타이머 모드에서 대기/일시정지/알람 상태일 때는 편리하게 조작하도록 유지
        if (this.mode === 'timer' && !this.timerRunning) {
            return;
        }

        this.hideTimer = setTimeout(() => {
            this.els.controlBar.classList.add('hidden-ui');
            if (document.fullscreenElement) {
                document.body.style.cursor = 'none';
            }
        }, 3000);
    }

    /**
     * 이벤트 바인딩
     */
    bindEvents() {
        // 시계 / 타이머 모드 전환
        this.els.btnMode.addEventListener('click', () => {
            this.switchMode(this.mode === 'clock' ? 'timer' : 'clock');
        });

        // 12/24시간 전환
        this.els.btnFormat.addEventListener('click', () => {
            this.is24Hour = !this.is24Hour;
            localStorage.setItem('flipClock_is24Hour', this.is24Hour);
            this.applySettingsUI();
        });

        // 초 단위 토글
        this.els.btnSeconds.addEventListener('click', () => {
            this.showSeconds = !this.showSeconds;
            localStorage.setItem('flipClock_showSeconds', this.showSeconds);
            this.applySettingsUI();
        });

        // 전체 화면 토글
        this.els.btnFullscreen.addEventListener('click', () => {
            if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen().catch(() => { });
            } else {
                document.exitFullscreen().catch(() => { });
            }
        });

        // 타이머 프리셋 버튼
        document.querySelectorAll('.preset-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const secs = parseInt(btn.dataset.preset, 10) || 0;
                this.setTimerDuration(secs);
            });
        });

        // 타이머 +- 증감 버튼
        document.querySelectorAll('.adjust-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const unit = btn.dataset.adjust;
                const delta = parseInt(btn.dataset.delta, 10) || 0;
                let h = parseInt(this.els.inputHour.value, 10) || 0;
                let m = parseInt(this.els.inputMinute.value, 10) || 0;
                let s = parseInt(this.els.inputSecond.value, 10) || 0;

                if (unit === 'hour') h = (h + delta + 100) % 100;
                if (unit === 'minute') m = (m + delta + 60) % 60;
                if (unit === 'second') s = (s + delta + 60) % 60;

                this.setTimerDuration(h * 3600 + m * 60 + s);
            });
        });

        // 타이머 직접 숫자 입력
        [this.els.inputHour, this.els.inputMinute, this.els.inputSecond].forEach(input => {
            input.addEventListener('change', () => {
                this.setTimerDuration(this.getSecondsFromInputs());
            });
        });

        // 타이머 시작 / 일시정지 / 초기화 / 알림 끄기
        this.els.btnTimerToggle.addEventListener('click', () => this.toggleTimer());
        this.els.btnTimerReset.addEventListener('click', () => this.resetTimer());
        this.els.btnTimerDismiss.addEventListener('click', () => this.dismissAlarm());

        // 스페이스바로 타이머 시작/일시정지 토글
        window.addEventListener('keydown', (e) => {
            if (this.mode === 'timer' && e.code === 'Space' && document.activeElement.tagName !== 'INPUT') {
                e.preventDefault();
                this.toggleTimer();
            }
        });

        // 전체 화면 상태 변경 감지
        document.addEventListener('fullscreenchange', () => {
            const isFs = !!document.fullscreenElement;
            this.els.labelFullscreen.textContent = isFs ? '전체화면 종료' : '전체화면';
            this.els.iconFsEnter.classList.toggle('hidden', isFs);
            this.els.iconFsExit.classList.toggle('hidden', !isFs);
        });

        // 마우스 움직임 및 화면 터치 시 컨트롤 바 표시
        ['mousemove', 'mousedown', 'touchstart', 'keydown'].forEach(evt => {
            window.addEventListener(evt, () => this.resetHideTimer(), { passive: true });
        });

        // 탭 전환 후 복귀 시 즉시 시간 동기화
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                this.updateClock();
            }
        });

        this.resetHideTimer();
    }
}

// 페이지 로드 완료 시 시계 실행
window.addEventListener('DOMContentLoaded', () => {
    new MechanicalFlipClock();
});
