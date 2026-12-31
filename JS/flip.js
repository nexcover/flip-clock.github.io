
/**
 * 기계식 3D 플립 시계 엔진
 */
class MechanicalFlipClock {
    constructor() {
        // 상태 관리 (localStorage로 사용자 설정 유지)
        this.is24Hour = localStorage.getItem('flipClock_is24Hour') !== 'false';
        this.showSeconds = localStorage.getItem('flipClock_showSeconds') !== 'false';

        // 한국어 요일 배열
        this.weekdays = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

        // DOM 요소 캐싱
        this.els = {
            container: document.getElementById('clock-container'),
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
            btnFormat: document.getElementById('btn-format'),
            labelFormat: document.getElementById('label-format'),
            btnSeconds: document.getElementById('btn-seconds'),
            labelSeconds: document.getElementById('label-seconds'),
            btnFullscreen: document.getElementById('btn-fullscreen'),
            labelFullscreen: document.getElementById('label-fullscreen'),
            iconFsEnter: document.getElementById('icon-fs-enter'),
            iconFsExit: document.getElementById('icon-fs-exit')
        };

        this.hideTimer = null;
        this.initCards();
        this.applySettingsUI();
        this.bindEvents();
        this.startTicking();
    }

    /**
     * 초기 플립 카드 구조 생성
     */
    initCards() {
        const now = new Date();
        const initialData = this.getFormattedTimeData(now);

        this.setupCardDOM(this.els.year, initialData.year);
        this.setupCardDOM(this.els.month, initialData.month);
        this.setupCardDOM(this.els.day, initialData.day);
        this.setupCardDOM(this.els.weekday, initialData.weekday);
        this.setupCardDOM(this.els.hour, initialData.hour);
        this.setupCardDOM(this.els.minute, initialData.minute);
        this.setupCardDOM(this.els.second, initialData.second);
    }

    /**
     * 단일 플립 카드 내부 HTML 초기화
     */
    setupCardDOM(el, initialValue) {
        el.dataset.value = initialValue;
        el.innerHTML = `
                    <div class="card-face top-face static-top"><span>${initialValue}</span></div>
                    <div class="card-face bottom-face static-bottom"><span>${initialValue}</span></div>
                    <div class="hinge-line"></div>
                `;
    }

    /**
     * 값이 변경될 때 3D 플립 애니메이션 실행
     */
    flipTo(el, newValue) {
        const currentValue = el.dataset.value;
        if (currentValue === newValue) return;

        el.dataset.value = newValue;

        const staticTop = el.querySelector('.static-top span');
        const staticBottom = el.querySelector('.static-bottom span');

        // 기존 진행 중인 애니메이션 잎(leaf) 제거 (빠른 탭 전환/리사이즈 대응)
        el.querySelectorAll('.flip-top-leaf, .flip-bottom-leaf').forEach(node => node.remove());

        // 1. 뒤쪽 상단 카드는 즉시 새로운 값으로 변경 (상단 잎이 접히면서 드러남)
        staticTop.textContent = newValue;
        // 2. 뒤쪽 하단 카드는 이전 값을 유지 (하단 잎이 덮기 전까지 보임)
        staticBottom.textContent = currentValue;

        // 3. 위에서 아래로 접히는 상단 잎 (이전 값 표시)
        const topLeaf = document.createElement('div');
        topLeaf.className = 'card-face top-face flip-top-leaf';
        topLeaf.innerHTML = `<span>${currentValue}</span>`;

        // 4. 중앙에서 아래로 펼쳐지는 하단 잎 (새로운 값 표시)
        const bottomLeaf = document.createElement('div');
        bottomLeaf.className = 'card-face bottom-face flip-bottom-leaf';
        bottomLeaf.innerHTML = `<span>${newValue}</span>`;

        el.appendChild(topLeaf);
        el.appendChild(bottomLeaf);

        // 애니메이션 종료 후 정적 카드 동기화 및 임시 잎 제거
        bottomLeaf.addEventListener('animationend', () => {
            staticBottom.textContent = newValue;
            topLeaf.remove();
            bottomLeaf.remove();
        }, { once: true });
    }

    /**
     * 현재 Date 객체에서 포맷팅된 문자열 추출
     */
    getFormattedTimeData(date) {
        const year = String(date.getFullYear());
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const weekday = this.weekdays[date.getDay()];

        let rawHours = date.getHours();
        const ampm = rawHours >= 12 ? 'PM' : 'AM';

        if (!this.is24Hour) {
            rawHours = rawHours % 12;
            if (rawHours === 0) rawHours = 12;
        }

        const hour = String(rawHours).padStart(2, '0');
        const minute = String(date.getMinutes()).padStart(2, '0');
        const second = String(date.getSeconds()).padStart(2, '0');

        return { year, month, day, weekday, hour, minute, second, ampm };
    }

    /**
     * 매 프레임/초마다 시간 동기화
     */
    updateClock() {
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
     * 사용자 설정 UI 반영
     */
    applySettingsUI() {
        // 12h / 24h UI
        this.els.labelFormat.textContent = this.is24Hour ? '24시간제' : '12시간제';

        // 초 표시 여부 UI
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

    /**
     * 컨트롤 바 자동 숨김 관리 (데스크 시계 모드용)
     */
    resetHideTimer() {
        this.els.controlBar.classList.remove('hidden-ui');
        document.body.style.cursor = 'default';

        clearTimeout(this.hideTimer);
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