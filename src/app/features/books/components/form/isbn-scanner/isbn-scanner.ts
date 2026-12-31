import { decodeScannerImage } from './isbn-scanner-image.utils';
import {
  IsbnScannerLoop,
  isPermissionDeniedError,
  waitForVideoReady,
  resolveCurrentFacing,
  resolveNextToggleFacing,
} from './isbn-scanner-loop.utils';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideAlertCircle,
  LucideCamera,
  LucideCameraOff,
  LucideDynamicIcon,
  LucideFlashlight,
  LucideFlashlightOff,
  LucideImagePlus,
  LucideRefreshCw,
  LucideSwitchCamera,
  LucideX,
} from '../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { BarcodeDecoderService } from '../../../services/barcode-decoder.service';
import {
  CameraStreamService,
  type StartCameraStreamOptions,
} from '../../../services/camera-stream.service';
import {
  buildCameraSwitchPlan,
  filterAndNormalizeCameras,
  type CameraSwitchPlan,
  type ScannerCameraDevice,
} from '../../../utils/camera-selection.utils';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';

export type { ScannerCameraDevice };

export type IsbnScannerState =
  'idle' | 'starting' | 'scanning' | 'processing-file' | 'error' | 'permission-denied';

@Component({
  selector: 'app-isbn-scanner',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent],
  templateUrl: './isbn-scanner.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
    '(document:keydown.escape)': 'closeScanner()',
  },
})
export class IsbnScannerComponent implements AfterViewInit, OnDestroy {
  protected readonly i18n = inject(I18nService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly uiState = inject(UiStateService);
  private readonly cameraStream = inject(CameraStreamService);
  private readonly barcodeDecoder = inject(BarcodeDecoderService);

  protected readonly Camera = LucideCamera;
  protected readonly CameraOff = LucideCameraOff;
  protected readonly RefreshCw = LucideRefreshCw;
  protected readonly SwitchCamera = LucideSwitchCamera;
  protected readonly Flashlight = LucideFlashlight;
  protected readonly FlashlightOff = LucideFlashlightOff;
  protected readonly ImagePlus = LucideImagePlus;
  protected readonly AlertCircle = LucideAlertCircle;
  protected readonly CloseIcon = LucideX;

  protected readonly videoEl = viewChild<ElementRef<HTMLVideoElement>>('videoEl');
  protected readonly closeBtn = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');

  readonly isbnDetected = output<string>();
  readonly closed = output<void>();

  protected readonly scannerState = signal<IsbnScannerState>('idle');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly selectedCameraId = signal<string>('');
  protected readonly activeFacing = signal<'rear' | 'front' | null>(null);

  protected readonly torchSupported = computed(() => this.cameraStream.torchSupported());
  protected readonly torchEnabled = computed(() => this.cameraStream.torchEnabled());

  protected readonly availableCameras = computed<ScannerCameraDevice[]>(() => {
    const lookup = this.i18n.t().bookForm.lookup;
    return filterAndNormalizeCameras(this.cameraStream.availableDevices(), {
      rearCamera: lookup.rearCamera,
      frontCamera: lookup.frontCamera,
      genericCameraPrefix: lookup.genericCameraPrefix,
    });
  });

  protected readonly cameraSwitchPlan = computed<CameraSwitchPlan>(() =>
    buildCameraSwitchPlan(this.availableCameras(), this.selectedCameraId() || null)
  );

  protected readonly nextToggleFacing = computed(() =>
    resolveNextToggleFacing(this.cameraSwitchPlan(), this.activeFacing(), this.selectedCameraId())
  );

  protected readonly toggleCameraLabel = computed(() => {
    const lookup = this.i18n.t().bookForm.lookup;
    return this.nextToggleFacing() === 'front'
      ? lookup.switchToFrontCamera
      : lookup.switchToRearCamera;
  });

  private destroyed = false;
  private startToken = 0;
  private readonly decodeLoop = new IsbnScannerLoop(
    () => !this.destroyed && this.scannerState() === 'scanning',
    () => this.videoEl()?.nativeElement,
    (video) => this.barcodeDecoder.decodeFromVideo(video),
    (isbn) => {
      if (this.hasEmittedCurrentSession) return;
      this.hasEmittedCurrentSession = true;
      this.stopCamera();
      this.isbnDetected.emit(isbn);
    }
  );
  private hasEmittedCurrentSession = false;

  constructor() {
    this.uiState.acquireScrollLock();
  }

  ngAfterViewInit(): void {
    queueMicrotask(() => this.closeBtn()?.nativeElement.focus({ preventScroll: true }));
    if (!this.appPreferences.scannerPreferPhotoMode()) {
      void this.startCamera();
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.startToken++;
    this.decodeLoop.stop();
    this.detachVideoElement();
    this.cameraStream.stopStream();
    this.uiState.releaseScrollLock();
  }

  /** Starts or restarts the live camera stream, attaches it to `<video>`, and begins decoding. */
  async startCamera(options?: StartCameraStreamOptions): Promise<void> {
    const token = ++this.startToken;
    this.decodeLoop.stop();
    this.hasEmittedCurrentSession = false;
    this.errorMessage.set(null);
    this.scannerState.set('starting');

    try {
      const stream = await this.cameraStream.startStream(options);
      if (this.destroyed || token !== this.startToken) {
        if (this.destroyed) {
          this.cameraStream.stopStream();
        }
        return;
      }

      const video = this.videoEl()?.nativeElement;
      if (!video) {
        this.cameraStream.stopStream();
        this.scannerState.set('error');
        this.errorMessage.set(this.i18n.t().bookForm.lookup.cameraUnavailableError);
        return;
      }

      video.srcObject = stream;
      await video.play();
      await waitForVideoReady(video);

      if (this.destroyed || token !== this.startToken) {
        if (this.destroyed) {
          this.detachVideoElement();
          this.cameraStream.stopStream();
        }
        return;
      }

      const trackSettings = this.cameraStream.activeTrackSettings();
      const resolvedDeviceId = trackSettings?.deviceId ?? '';
      this.selectedCameraId.set(resolvedDeviceId);
      const currentFacing = resolveCurrentFacing(
        options?.facingMode,
        resolvedDeviceId,
        this.cameraStream.activeTrackSettings()?.facingMode,
        this.availableCameras()
      );
      this.activeFacing.set(currentFacing);
      this.cameraStream.grantCameraConsent();

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        await this.cameraStream.enhanceActiveTrack(videoTrack);
        if (
          this.appPreferences.scannerAutoTorch() &&
          currentFacing !== 'front' &&
          this.cameraStream.torchSupported() &&
          !this.cameraStream.torchEnabled()
        ) {
          void this.cameraStream.toggleTorch();
        }
      }

      this.scannerState.set('scanning');
      this.decodeLoop.start();
    } catch (error: unknown) {
      if (this.destroyed || token !== this.startToken) {
        return;
      }

      this.detachVideoElement();
      this.cameraStream.stopStream();

      if (isPermissionDeniedError(error)) {
        this.scannerState.set('permission-denied');
        this.errorMessage.set(this.i18n.t().bookForm.lookup.permissionError);
        return;
      }

      this.scannerState.set('error');
      this.errorMessage.set(this.i18n.t().bookForm.lookup.cameraUnavailableError);
    }
  }

  /** Stops the camera and closes the scanner modal. */
  closeScanner(): void {
    this.stopCamera();
    this.closed.emit();
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.closeScanner();
    }
  }

  /** Stops the decode loop, detaches the `<video>` element, and releases all camera tracks. */
  stopCamera(): void {
    this.startToken++;
    this.decodeLoop.stop();
    this.detachVideoElement();
    this.cameraStream.stopStream();
    this.scannerState.set('idle');
  }

  /** Restarts the live camera using default selection preferences. */
  restartCamera(): void {
    void this.startCamera();
  }

  /** Switches between rear and front camera facing modes with one tap. */
  toggleFacingMode(): void {
    const nextFacing = this.nextToggleFacing() === 'front' ? 'user' : 'environment';
    void this.startCamera({ facingMode: nextFacing });
  }

  /** Switches to an explicit camera device ID from the desktop device selector. */
  onCameraChange(cameraId: string): void {
    if (!cameraId) {
      return;
    }
    this.selectedCameraId.set(cameraId);
    void this.startCamera({ deviceId: cameraId });
  }

  protected readonly cameraSelectOptions = computed<readonly UiSelectOption[]>(() =>
    this.cameraSwitchPlan().cameras.map((camera) => ({
      value: camera.id,
      label: camera.label,
    }))
  );

  protected onCameraSelectChange(cameraId: string): void {
    if (cameraId) {
      this.onCameraChange(cameraId);
    }
  }

  /** Toggles the device flashlight/torch when supported by the active video track. */
  async toggleTorch(): Promise<void> {
    await this.cameraStream.toggleTorch();
  }

  /** Decodes a barcode from a user-selected static image file. */
  async onFileSelected(event: Event): Promise<void> {
    await decodeScannerImage(event, {
      prepare: () => {
        this.errorMessage.set(null);
        this.decodeLoop.stop();
        this.detachVideoElement();
        this.cameraStream.stopStream();
        this.scannerState.set('processing-file');
      },
      decode: (file) => this.barcodeDecoder.decodeFromImageFile(file),
      isDestroyed: () => this.destroyed,
      onIsbn: (isbn) => {
        this.scannerState.set('idle');
        if (!this.hasEmittedCurrentSession) {
          this.hasEmittedCurrentSession = true;
          this.isbnDetected.emit(isbn);
        }
      },
      onError: (invalid) => {
        this.scannerState.set('error');
        const lookup = this.i18n.t().bookForm.lookup;
        this.errorMessage.set(invalid ? lookup.invalidBarcodeError : lookup.noBarcodeInImageError);
      },
    });
  }

  private detachVideoElement(): void {
    const video = this.videoEl()?.nativeElement;
    if (video) {
      video.srcObject = null;
    }
  }
}
