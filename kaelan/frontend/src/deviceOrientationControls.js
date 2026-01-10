import * as THREE from 'three';

/**
 * DeviceOrientationControls for Mobile AR Experience
 *
 * Maps phone motion (gyroscope/accelerometer) to camera rotation
 * so users can look around the virtual room by moving their phone.
 *
 * Based on THREE.DeviceOrientationControls but simplified for our use case.
 */
export class DeviceOrientationControls {
  constructor(camera) {
    this.camera = camera;
    this.enabled = true;

    this.deviceOrientation = {};
    this.screenOrientation = 0;

    this.alphaOffset = 0; // For calibration

    this.onDeviceOrientationChangeEvent = this.onDeviceOrientationChange.bind(this);
    this.onScreenOrientationChangeEvent = this.onScreenOrientationChange.bind(this);

    this.connect();
  }

  /**
   * Request permission (required on iOS 13+)
   */
  async requestPermission() {
    if (typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const response = await DeviceOrientationEvent.requestPermission();
        if (response === 'granted') {
          console.log('✓ Device orientation permission granted');
          return true;
        } else {
          console.warn('Device orientation permission denied');
          return false;
        }
      } catch (error) {
        console.error('Error requesting device orientation permission:', error);
        return false;
      }
    }
    // Permission not needed on Android or older iOS
    return true;
  }

  connect() {
    this.onScreenOrientationChange();

    window.addEventListener('orientationchange', this.onScreenOrientationChangeEvent);
    window.addEventListener('deviceorientation', this.onDeviceOrientationChangeEvent);

    this.enabled = true;
  }

  disconnect() {
    window.removeEventListener('orientationchange', this.onScreenOrientationChangeEvent);
    window.removeEventListener('deviceorientation', this.onDeviceOrientationChangeEvent);

    this.enabled = false;
  }

  onDeviceOrientationChange(event) {
    this.deviceOrientation = event;
  }

  onScreenOrientationChange() {
    this.screenOrientation = window.orientation || 0;
  }

  /**
   * Set calibration offset (call when user taps to set anchor)
   */
  calibrate() {
    if (this.deviceOrientation.alpha !== null) {
      this.alphaOffset = this.deviceOrientation.alpha;
      console.log('✓ Calibrated at alpha:', this.alphaOffset);
    }
  }

  /**
   * Update camera rotation based on device orientation
   * Call this in your animation loop
   */
  update() {
    if (!this.enabled) return;

    const device = this.deviceOrientation;

    if (device.alpha !== null && device.beta !== null && device.gamma !== null) {
      const alpha = THREE.MathUtils.degToRad(device.alpha) - THREE.MathUtils.degToRad(this.alphaOffset);
      const beta = THREE.MathUtils.degToRad(device.beta);
      const gamma = THREE.MathUtils.degToRad(device.gamma);
      const orient = THREE.MathUtils.degToRad(this.screenOrientation);

      this.setObjectQuaternion(
        this.camera.quaternion,
        alpha,
        beta,
        gamma,
        orient
      );
    }
  }

  /**
   * Convert device orientation to camera quaternion
   */
  setObjectQuaternion(quaternion, alpha, beta, gamma, orient) {
    const zee = new THREE.Vector3(0, 0, 1);
    const euler = new THREE.Euler();
    const q0 = new THREE.Quaternion();
    const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // Rotate camera

    euler.set(beta, alpha, -gamma, 'YXZ');
    quaternion.setFromEuler(euler);
    quaternion.multiply(q1);
    quaternion.multiply(q0.setFromAxisAngle(zee, -orient));
  }

  dispose() {
    this.disconnect();
  }
}