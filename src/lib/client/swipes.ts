export type Step = -1 | 1;

export interface SwipeHandlers {
  /** Whether there is something on that side. */
  readonly canGo: (step: Step) => boolean;
  readonly onstart: () => void;
  /** Without a step, everything is back in its place. */
  readonly onend: (step: Step | undefined) => void;
}

interface Touch {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly at: number;
}

/** In pixels. Less than this can also be a finger that did not mean to move. */
const smallest = 10;
/** In milliseconds. */
const slide = 180;
/** In pixels. The style of the pictures on both sides has the same distance. */
const gap = 16;

/** A long swipe counts, and so does a short one that is fast. */
export function stepOf(distance: number, duration: number, width: number): Step | undefined {
  const length = Math.abs(distance);
  const isFast = length > 30 && length / Math.max(duration, 1) > 0.4;
  if (length <= width / 4 && !isFast) return undefined;
  return distance < 0 ? 1 : -1;
}

function isZoomedIn(): boolean {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}

/**
 * Lets an element follow a finger to the left or right. Scrolling up and down and zooming in
 * stay with the browser, and so does moving around in what is zoomed in.
 */
class SwipeFollower {
  readonly #element: HTMLElement;
  readonly #handlers: SwipeHandlers;
  #touch: Touch | undefined;
  #isMoving = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** What remains to be done once the element has stopped sliding. */
  #finish: (() => void) | undefined;

  constructor(element: HTMLElement, handlers: SwipeHandlers) {
    this.#element = element;
    this.#handlers = handlers;
    this.adapt();
  }

  adapt = (): void => {
    this.#element.style.touchAction = isZoomedIn() ? 'auto' : 'pan-y pinch-zoom';
  };

  down = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch') return;
    // Somebody who swipes on does not wait for the previous picture to stop.
    this.#finish?.();
    // A second finger is for zooming.
    if (!event.isPrimary) return this.cancel();
    // In a video, a finger goes to another moment.
    if (isZoomedIn() || event.target instanceof HTMLMediaElement) return;
    const { pointerId: id, clientX: x, clientY: y, timeStamp: at } = event;
    this.#touch = { id, x, y, at };
  };

  move = (event: PointerEvent): void => {
    const touch = this.#touch;
    if (touch?.id !== event.pointerId) return;
    const [x, y] = [event.clientX - touch.x, event.clientY - touch.y];
    if (!this.#isMoving && !this.#start(event, Math.abs(x), Math.abs(y))) return;
    // At the first and last one, it follows only a little.
    const isPossible = this.#handlers.canGo(x < 0 ? 1 : -1);
    this.#place(isPossible ? x : x / 4);
  };

  up = (event: PointerEvent): void => {
    const touch = this.#touch;
    if (touch?.id !== event.pointerId) return;
    const [distance, duration] = [event.clientX - touch.x, event.timeStamp - touch.at];
    const step = stepOf(distance, duration, this.#element.clientWidth);
    this.#settle(step && this.#handlers.canGo(step) ? step : undefined);
  };

  cancel = (): void => this.#settle(undefined);

  stop(): void {
    clearTimeout(this.#timer);
  }

  /** Only a movement to the side is a swipe. */
  #start({ pointerId }: PointerEvent, x: number, y: number): boolean {
    if (Math.max(x, y) < smallest) return false;
    if (y >= x) {
      this.#touch = undefined;
      return false;
    }
    this.#isMoving = true;
    this.#element.setPointerCapture(pointerId);
    this.#handlers.onstart();
    return true;
  }

  #settle(step: Step | undefined): void {
    this.#touch = undefined;
    if (!this.#isMoving) return;
    this.#isMoving = false;
    this.#finish = () => {
      clearTimeout(this.#timer);
      this.#finish = undefined;
      this.#element.style.transition = '';
      this.#element.style.transform = '';
      this.#handlers.onend(step);
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return this.#finish();
    this.#element.style.transition = `transform ${slide}ms ease-out`;
    this.#place(step ? -step * (this.#element.clientWidth + gap) : 0);
    this.#timer = setTimeout(this.#finish, slide);
  }

  #place(x: number): void {
    this.#element.style.transform = `translateX(${x}px)`;
  }
}

/** For an element with something to its left and right that can take its place. */
export function followSwipes(handlers: SwipeHandlers) {
  return (element: HTMLElement): (() => void) => {
    const follower = new SwipeFollower(element, handlers);
    const listening = new AbortController();
    const { signal } = listening;
    element.addEventListener('pointerdown', follower.down, { signal });
    element.addEventListener('pointermove', follower.move, { signal });
    element.addEventListener('pointerup', follower.up, { signal });
    element.addEventListener('pointercancel', follower.cancel, { signal });
    window.visualViewport?.addEventListener('resize', follower.adapt, { signal });
    return () => {
      listening.abort();
      follower.stop();
    };
  };
}
