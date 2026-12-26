import test from 'node:test';
import assert from 'node:assert/strict';
import { generateUnityPackageFiles } from './unityPackage';
import { DEFAULT_CONFIG } from './types';

test('generateUnityPackageFiles creates all expected runtime, editor, and metadata files', () => {
  const files = generateUnityPackageFiles(DEFAULT_CONFIG);
  const paths = files.map((f) => f.path);

  assert.ok(paths.includes('Runtime/Scripts/MovementController.cs'));
  assert.ok(paths.includes('Runtime/Scripts/GroundDetector.cs'));
  assert.ok(paths.includes('Runtime/Scripts/InteractionSystem.cs'));
  assert.ok(paths.includes('Runtime/Scripts/InteractableTrigger.cs'));
  assert.ok(paths.includes('Runtime/Scripts/CameraFollow.cs'));
  assert.ok(paths.includes('Runtime/Scripts/AnimationEventRelay.cs'));
  assert.ok(paths.includes('Editor/MovementControllerEditor.cs'));
  assert.ok(paths.includes('Editor/AnimationSetupWizard.cs'));
  assert.ok(paths.includes('Runtime/Animator/HumanoidLocomotion.yaml'));
  assert.ok(paths.includes('package.json'));
  assert.ok(paths.includes('Documentation/README.md'));
  assert.ok(paths.includes('Runtime/Scripts/CameraTransitionController.cs'));
  assert.ok(paths.includes('Runtime/Scripts/UrpMotionBlurAdapter.cs'));
  assert.ok(paths.includes('Tests/Editor/CameraTransitionTests.cs'));
});

test('generateUnityPackageFiles injects custom config values into C# and package.json', () => {
  const custom = {
    ...DEFAULT_CONFIG,
    runSpeed: 7.5,
    jumpHeight: 2.25,
    applyRootMotion: false,
    packageName: 'com.acme.locomotion',
    authorName: 'Acme Games',
  };
  const files = generateUnityPackageFiles(custom);

  const mc = files.find((f) => f.name === 'MovementController.cs')!;
  assert.ok(mc.content.includes('public float runSpeed = 7.5f;'));
  assert.ok(mc.content.includes('public float jumpHeight = 2.25f;'));
  assert.ok(mc.content.includes('public bool useRootMotion = false;'));

  const pkg = JSON.parse(files.find((f) => f.name === 'package.json')!.content);
  assert.equal(pkg.name, 'com.acme.locomotion');
  assert.equal(pkg.author.name, 'Acme Games');
});
