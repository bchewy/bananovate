# ROOMTHINK Mobile AR - Future View Guide

## What's Been Built

You now have a **mobile AR experience** that lets users:
1. Use their phone camera to see the real world
2. Look around a virtual 3D room using phone motion sensors
3. Experience the "Future View" - stepping into their renovated space

## Files Created

- [frontend/src/deviceOrientationControls.js](frontend/src/deviceOrientationControls.js) - Gyroscope/accelerometer controls
- [frontend/public/mobile.html](frontend/public/mobile.html) - Mobile AR interface

## How It Works

### User Flow

1. **Welcome Screen** - User taps "Start Future View"
2. **Camera Permission** - App requests camera access
3. **Motion Permission** - App requests device orientation (gyroscope)
4. **Calibration** - User points camera and taps "Set Anchor Point"
5. **Future View** - 3D room loads, user can look around by moving phone

### Technical Flow

```
Phone Camera Feed → DeviceOrientation → 3D Camera Rotation → Rendered Scene
```

- Camera feed shows in background (or can be hidden)
- Phone motion controls 3D camera rotation
- User looks around virtual room by moving phone
- 3D scene renders on top of camera feed

## Testing on Mobile

### Option 1: Local Network (Recommended for Testing)

1. **Start dev server**
```bash
cd /Users/kaelanwan/Documents/Projects/bananovate/kaelan
npm run dev
```

2. **Get your computer's local IP**
```bash
# On Mac:
ifconfig | grep "inet " | grep -v 127.0.0.1

# Look for something like: 192.168.1.x
```

3. **Access from phone**
   - Make sure phone is on same WiFi network
   - Open Safari/Chrome on phone
   - Go to: `http://192.168.1.x:5173/mobile.html`
   - Replace `x` with your actual IP

4. **Grant Permissions**
   - Allow camera access
   - Allow motion sensors (iOS will ask)

### Option 2: HTTPS (Required for iOS in Production)

**Important:** iOS requires HTTPS for camera and motion sensors (except localhost).

For production/demo, you need to:
- Deploy to a hosting service with HTTPS (Vercel, Netlify, etc.)
- Or use ngrok for temporary HTTPS tunnel

**Quick ngrok setup:**
```bash
# Install ngrok (if not installed)
brew install ngrok

# Run dev server
npm run dev

# In another terminal, create tunnel
ngrok http 5173

# Use the HTTPS URL on your phone
```

### Option 3: USB Debugging

**iOS (Safari):**
1. Connect iPhone to Mac with USB
2. Enable Web Inspector on iPhone: Settings → Safari → Advanced → Web Inspector
3. Open Safari on Mac → Develop → [Your iPhone] → localhost

**Android (Chrome):**
1. Connect Android to computer with USB
2. Enable USB Debugging: Settings → Developer Options → USB Debugging
3. Open Chrome on computer → chrome://inspect → Inspect device

## Expected Behavior

### On Start
- Welcome screen with gradient background
- "Start Future View" button

### After Camera Permission
- Camera feed appears in background
- Instructions overlay: "Hold phone upright"
- "Set Anchor Point" button

### After Calibration
- Crosshair animation (1 second)
- "Enter Future View" button appears

### In Future View
- 3D room loads with furniture
- Move phone around to look at different parts of room
- Phone rotation controls 3D camera
- Can see furniture from all angles

## Troubleshooting

### "Camera permission denied"
- Check browser permissions for camera
- On iOS: Settings → Safari → Camera
- Try reloading page

### "Motion sensor permission denied"
- iOS 13+ requires explicit permission
- Tap "Start Future View" again
- Should see iOS permission popup

### Scene doesn't rotate with phone
- Check if device orientation is supported: `window.DeviceOrientationEvent`
- Some browsers don't support it in iframe
- Must use HTTPS on iOS (except localhost)
- Try calibrating again

### 3D scene is upside down or rotated wrong
- Tap "Set Anchor Point" while holding phone upright
- Make sure phone is in portrait mode
- Calibration aligns the virtual room to phone position

### Performance issues
- Close other browser tabs
- Reduce scene complexity (fewer furniture items)
- Make sure phone isn't in low power mode
- Try newer phone (iPhone 12+, Android flagship)

### Black screen instead of camera
- Camera might not have permission
- Try a different browser (Safari on iOS, Chrome on Android)
- Check if another app is using camera

## Customizing the Experience

### Change the 3D Scene

Edit [frontend/public/mobile.html](frontend/public/mobile.html:310):
```javascript
// Instead of EXAMPLE_SCENE, use a different scene
import { getScene } from '../../scene/testScenes.js';

// In btnEnterFutureView click handler:
const myScene = getScene('compact_modern'); // or any other scene
await renderer.renderScene(myScene);
```

### Adjust Camera Height

Edit [frontend/public/mobile.html](frontend/public/mobile.html:363):
```javascript
// Current: 1.6m (average eye level)
renderer.camera.position.set(0, 1.6, 0);

// Taller person:
renderer.camera.position.set(0, 1.8, 0);

// Seated:
renderer.camera.position.set(0, 1.2, 0);
```

### Hide Camera Feed (Show Only 3D)

Edit [frontend/public/mobile.html](frontend/public/mobile.html:413):
```javascript
// Uncomment this line to hide camera
video.style.display = 'none';
```

### Change Background Color

Edit [frontend/src/deviceOrientationControls.js](frontend/src/deviceOrientationControls.js) or in mobile.html:
```javascript
// Current: transparent background (shows camera)
renderer.scene.background = null;

// Black background:
renderer.scene.background = new THREE.Color(0x000000);

// Sky blue:
renderer.scene.background = new THREE.Color(0x87ceeb);
```

## Integration with Gemini Live

When you integrate with Gemini Live (EPIC 1), you can:

1. **Voice-driven scene changes**
```javascript
gemini.on('scene', (sceneGraph) => {
  if (state === 'viewing' && renderer) {
    renderer.renderScene(sceneGraph);
  }
});
```

2. **Live edits while viewing**
```javascript
// User says: "Make the sofa darker"
sceneGraph.objects[0].material = 'fabric_dark';
renderer.renderScene(sceneGraph);
```

3. **Room scanning before Future View**
```javascript
// User scans room with camera
// Gemini analyzes dimensions
// Generates scene graph
// Then enter Future View with custom room size
```

## Performance Tips

### Mobile Optimization

1. **Limit polygon count** - Use low-poly models (<10k polygons each)
2. **Reduce shadows** - Disable for accessories, keep for main furniture
3. **Simplify materials** - Use standard materials, not fancy shaders
4. **Object count** - Keep under 15-20 objects total

### Battery Saving

The experience is CPU/GPU intensive. To improve battery:
- Reduce framerate: `renderer.renderer.setAnimationLoop()` with throttling
- Lower resolution: `renderer.renderer.setPixelRatio(1)`
- Pause when not visible (already implemented)

## Architecture Notes

### Why DeviceOrientation instead of WebXR?

- **WebXR**: Full AR with plane detection, anchors, occlusion
  - Requires specialized hardware
  - Complex setup
  - Limited browser support

- **DeviceOrientation** (our choice): Simple gyroscope controls
  - Works on all modern phones
  - Simple implementation
  - Good enough for "Future View" illusion
  - Stable and performant

We chose DeviceOrientation because:
- ✓ Works on iPhone and Android
- ✓ No special hardware needed
- ✓ Simple calibration
- ✓ Stable experience
- ✓ Good enough for hackathon demo

### Camera Feed Strategy

We show camera feed as background for:
- Sense of reality/context
- Better spatial awareness
- Hybrid AR feel

You can turn it off for:
- Pure virtual experience
- Better performance
- Less distraction

## Next Steps

### Immediate Testing

1. Run `npm run dev`
2. Get local IP address
3. Open `http://[IP]:5173/mobile.html` on phone
4. Test the full flow

### Integration with EPIC 1 (Gemini Live)

Once you have Gemini Live working:
1. User scans room with camera
2. Gemini analyzes and generates scene graph
3. User describes intent ("modern, minimalist")
4. Gemini outputs scene graph JSON
5. User taps "Enter Future View"
6. This mobile AR system renders it!

### Advanced Features (Optional)

- [ ] Manual furniture placement (tap to move)
- [ ] Voice commands while in Future View
- [ ] Screenshot/recording for sharing
- [ ] Multiple room presets
- [ ] Budget comparison view
- [ ] Before/after toggle

## Device Compatibility

### Tested/Expected to Work

- ✓ iPhone 8+ (iOS 13+) with Safari
- ✓ Modern Android phones with Chrome
- ✓ iPad with Safari

### Known Issues

- iOS requires HTTPS (except localhost)
- Some Android browsers don't support DeviceOrientation
- Older phones may have performance issues
- Landscape mode not optimized yet

## Demo Script

For your hackathon demo:

1. **Open on phone** - Show mobile.html
2. **Welcome screen** - "This is ROOMTHINK Future View"
3. **Tap Start** - Grant camera and motion permissions
4. **Show camera feed** - "Camera is now active"
5. **Tap Set Anchor** - "Calibrating to your space"
6. **Tap Enter Future View** - "Loading your future room"
7. **Look around** - Move phone to show different angles
8. **Explain** - "This is your HDB flat after renovation"
9. **Voice integration** - "In full version, Gemini Live controls this"

## Resources

- [DeviceOrientationEvent API](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent)
- [MediaDevices.getUserMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [Three.js Mobile Performance](https://threejs.org/docs/#manual/en/introduction/Performance-tips)

## Success Criteria

You've successfully implemented Future View if:
- ✓ Camera feed shows on phone
- ✓ Permissions are requested properly
- ✓ 3D scene renders over camera
- ✓ Moving phone rotates view
- ✓ Can see furniture from all angles
- ✓ Performance is smooth (30+ fps)
- ✓ Works on both iOS and Android

---

**Next:** Test on your phone, then integrate with Gemini Live! 🚀📱