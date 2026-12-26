import JSZip from 'jszip';
import { ANIMATION_CLIPS } from './catalog';
import type { MovementConfig } from './types';

export interface PackageFileEntry {
  path: string;
  folder: string;
  name: string;
  language: 'csharp' | 'json' | 'markdown' | 'yaml';
  description: string;
  content: string;
}

function fmtFloat(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}f` : `${rounded}f`;
}

export function generateUnityPackageFiles(config: MovementConfig): PackageFileEntry[] {
  const movementController = `using UnityEngine;

namespace MovementAnimsetClone
{
    [RequireComponent(typeof(Animator), typeof(CharacterController))]
    public class MovementController : MonoBehaviour
    {
        [Header("Speeds")]
        public float walkSpeed = ${fmtFloat(config.walkSpeed)};
        public float runSpeed = ${fmtFloat(config.runSpeed)};
        public float crouchSpeed = ${fmtFloat(config.crouchSpeed)};

        [Header("Rotation")]
        public float rotationSpeed = ${fmtFloat(config.rotationSpeed)};

        [Header("Gravity")]
        public float gravity = ${fmtFloat(config.gravity)};
        public float jumpHeight = ${fmtFloat(config.jumpHeight)};

        [Header("Motion Mode")]
        public bool useRootMotion = ${config.applyRootMotion ? 'true' : 'false'};
        public float dampTime = ${fmtFloat(config.transitionDuration)};

        private Animator animator;
        private CharacterController controller;
        private GroundDetector groundDetector;

        private Vector3 velocity;
        private bool isCrouching;
        private int attackIndex;

        private static readonly int SpeedHash     = Animator.StringToHash("Speed");
        private static readonly int DirectionHash = Animator.StringToHash("Direction");
        private static readonly int GroundedHash  = Animator.StringToHash("IsGrounded");
        private static readonly int CrouchHash    = Animator.StringToHash("IsCrouching");
        private static readonly int JumpHash      = Animator.StringToHash("Jump");
        private static readonly int AttackHash    = Animator.StringToHash("Attack");

        void Awake()
        {
            animator = GetComponent<Animator>();
            controller = GetComponent<CharacterController>();
            groundDetector = GetComponent<GroundDetector>();
            animator.applyRootMotion = useRootMotion;
        }

        void Update()
        {
            animator.applyRootMotion = useRootMotion;
            HandleInput();
            HandleGravity();
        }

        private void HandleInput()
        {
            float h = Input.GetAxisRaw("Horizontal");
            float v = Input.GetAxisRaw("Vertical");

            Vector3 input = new Vector3(h, 0f, v);
            if (input.sqrMagnitude > 0.01f) input.Normalize();

            // Otáčení postavy směrem vstupu (kamerově relativní lze doplnit)
            if (input.sqrMagnitude > 0.01f)
            {
                Quaternion targetRot = Quaternion.LookRotation(input);
                transform.rotation = Quaternion.Slerp(
                    transform.rotation, targetRot, rotationSpeed * Time.deltaTime);
            }

            // Crouch toggle
            if (Input.GetKeyDown(KeyCode.C)) isCrouching = !isCrouching;

            // Výpočet rychlosti
            bool running = Input.GetKey(KeyCode.LeftShift) && !isCrouching;
            float maxSpeed = isCrouching ? crouchSpeed : (running ? runSpeed : walkSpeed);
            float targetSpeed = input.magnitude * maxSpeed;

            // Update Animatoru (smooth damp)
            animator.SetFloat(SpeedHash, runSpeed > 0f ? targetSpeed / runSpeed : 0f, dampTime, Time.deltaTime);
            animator.SetFloat(DirectionHash, h, dampTime, Time.deltaTime);
            animator.SetBool(GroundedHash, groundDetector == null || groundDetector.IsGrounded);
            animator.SetBool(CrouchHash, isCrouching);

            // In-Place režim řídí pohyb přímo přes CharacterController
            if (!useRootMotion)
            {
                controller.Move(input * targetSpeed * Time.deltaTime);
            }

            // Skok
            if (Input.GetKeyDown(KeyCode.Space) && (groundDetector == null || groundDetector.IsGrounded))
            {
                velocity.y = Mathf.Sqrt(jumpHeight * -2f * gravity);
                animator.SetTrigger(JumpHash);
            }

            // Základní útok
            if (Input.GetKeyDown(KeyCode.F) && (groundDetector == null || groundDetector.IsGrounded))
            {
                attackIndex = (attackIndex + 1) % 2;
                animator.SetTrigger(AttackHash);
            }
        }

        private void HandleGravity()
        {
            bool grounded = groundDetector == null || groundDetector.IsGrounded;
            if (grounded && velocity.y < 0f)
                velocity.y = -2f;

            velocity.y += gravity * Time.deltaTime;
            controller.Move(velocity * Time.deltaTime);
        }

        // Root motion se aplikuje zde – CharacterController je řízen animací
        void OnAnimatorMove()
        {
            if (!useRootMotion) return;

            Vector3 rootDelta = animator.deltaPosition;
            rootDelta.y = 0f; // vertikálu řeší gravity
            controller.Move(rootDelta);

            if (animator.deltaRotation != Quaternion.identity)
                transform.rotation *= animator.deltaRotation;
        }
    }
}
`;

  const groundDetector = `using UnityEngine;

namespace MovementAnimsetClone
{
    public class GroundDetector : MonoBehaviour
    {
        public float rayLength = ${fmtFloat(config.rayLength)};
        public LayerMask groundMask = ~0;
        public float sphereRadius = ${fmtFloat(config.sphereRadius)};

        public bool IsGrounded { get; private set; }

        void Update()
        {
            Vector3 origin = transform.position + Vector3.up * 0.1f;
            IsGrounded = Physics.SphereCast(
                origin, sphereRadius, Vector3.down,
                out _, rayLength, groundMask);
        }

#if UNITY_EDITOR
        void OnDrawGizmosSelected()
        {
            Gizmos.color = IsGrounded ? new Color(0.06f, 0.72f, 0.51f) : new Color(0.85f, 0.47f, 0.02f);
            Vector3 origin = transform.position + Vector3.up * 0.1f;
            Gizmos.DrawWireSphere(origin + Vector3.down * rayLength, sphereRadius);
            Gizmos.DrawLine(origin, origin + Vector3.down * rayLength);
        }
#endif
    }
}
`;

  const interactionSystem = `using UnityEngine;

namespace MovementAnimsetClone
{
    [RequireComponent(typeof(Animator))]
    public class InteractionSystem : MonoBehaviour
    {
        public float range = ${fmtFloat(config.interactRange)};
        public LayerMask interactableMask = ~0;
        public InteractableTrigger ActiveTrigger { get; private set; }

        private Animator animator;
        private static readonly int InteractHash = Animator.StringToHash("Interact");

        void Awake() => animator = GetComponent<Animator>();

        void Update()
        {
            ActiveTrigger = FindNearestTrigger();

            if (Input.GetKeyDown(KeyCode.E))
            {
                if (ActiveTrigger != null)
                {
                    ActiveTrigger.Trigger(animator);
                    return;
                }

                Vector3 origin = transform.position + Vector3.up;
                if (Physics.Raycast(origin, transform.forward, out var hit, range, interactableMask))
                {
                    animator.SetTrigger(InteractHash);
                    hit.collider.SendMessage("OnInteract", SendMessageOptions.DontRequireReceiver);
                }
            }
        }

        private InteractableTrigger FindNearestTrigger()
        {
            InteractableTrigger best = null;
            float bestDist = float.MaxValue;
            foreach (var trigger in InteractableTrigger.All)
            {
                float d = Vector3.Distance(transform.position, trigger.transform.position);
                if (d <= Mathf.Max(range, trigger.interactionRadius) && d < bestDist)
                {
                    bestDist = d;
                    best = trigger;
                }
            }
            return best;
        }
    }
}
`;

  const interactableTrigger = `using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Events;

namespace MovementAnimsetClone
{
    public class InteractableTrigger : MonoBehaviour
    {
        public static readonly List<InteractableTrigger> All = new List<InteractableTrigger>();

        [Header("Proximity Prompt")]
        public string actionLabel = "Interagovat";
        public string animatorTriggerName = "Interact";
        public float interactionRadius = ${fmtFloat(config.interactRange)};
        public KeyCode interactKey = KeyCode.E;

        [Header("Events")]
        public UnityEvent onInteract;

        public bool IsPlayerNearby { get; private set; }

        void OnEnable() => All.Add(this);
        void OnDisable() => All.Remove(this);

        public void Trigger(Animator playerAnimator)
        {
            if (playerAnimator != null && !string.IsNullOrEmpty(animatorTriggerName))
            {
                playerAnimator.SetTrigger(animatorTriggerName);
            }
            onInteract?.Invoke();
        }

#if UNITY_EDITOR
        void OnDrawGizmosSelected()
        {
            Gizmos.color = new Color(0.85f, 0.47f, 0.02f, 0.65f);
            Gizmos.DrawWireSphere(transform.position, interactionRadius);
        }
#endif
    }
}
`;

  const cameraFollow = `using UnityEngine;

namespace MovementAnimsetClone
{
    public class CameraFollow : MonoBehaviour
    {
        public Transform target;
        public Vector3 offset = new Vector3(0f, 3.2f, -5.6f);
        public float smoothSpeed = 8f;
        public Vector3 lookOffset = new Vector3(0f, 1.1f, 0f);

        void LateUpdate()
        {
            if (target == null) return;

            Vector3 desired = target.position + offset;
            float t = 1f - Mathf.Exp(-smoothSpeed * Time.deltaTime);
            transform.position = Vector3.Lerp(transform.position, desired, t);
            transform.LookAt(target.position + lookOffset);
        }
    }
}
`;

  const eventRelay = `using System;
using UnityEngine;

namespace MovementAnimsetClone
{
    public class AnimationEventRelay : MonoBehaviour
    {
        public event Action<string> OnAnimationEvent;

        // Volá se z AnimationEventu v klipu (např. Footstep_L, PunchHit_R)
        public void Raise(string tag) => OnAnimationEvent?.Invoke(tag);
    }
}
`;

  const controllerEditor = `using UnityEditor;
using UnityEngine;

namespace MovementAnimsetClone.Editor
{
    [CustomEditor(typeof(MovementController))]
    public class MovementControllerEditor : UnityEditor.Editor
    {
        public override void OnInspectorGUI()
        {
            var mc = (MovementController)target;
            var go = mc.gameObject;

            EditorGUILayout.HelpBox("${config.displayName} – Player Setup", MessageType.Info);

            if (go.GetComponent<Animator>() == null ||
                go.GetComponent<CharacterController>() == null ||
                go.GetComponent<GroundDetector>() == null)
            {
                EditorGUILayout.HelpBox("Chybí povinné komponenty – lze je jedním kliknutím doplnit.", MessageType.Warning);
                if (GUILayout.Button("Doplnit komponenty"))
                {
                    if (go.GetComponent<Animator>() == null) Undo.AddComponent<Animator>(go);
                    if (go.GetComponent<CharacterController>() == null) Undo.AddComponent<CharacterController>(go);
                    if (go.GetComponent<GroundDetector>() == null) Undo.AddComponent<GroundDetector>(go);
                    if (go.GetComponent<InteractionSystem>() == null) Undo.AddComponent<InteractionSystem>(go);
                    if (go.GetComponent<AnimationEventRelay>() == null) Undo.AddComponent<AnimationEventRelay>(go);
                }
            }

            var anim = go.GetComponent<Animator>();
            if (anim != null && anim.runtimeAnimatorController == null)
            {
                var defaultCtrl = Resources.Load<RuntimeAnimatorController>("HumanoidLocomotion");
                if (defaultCtrl != null)
                {
                    anim.runtimeAnimatorController = defaultCtrl;
                    EditorUtility.SetDirty(anim);
                }
            }

            DrawDefaultInspector();
        }
    }
}
`;

  const setupWizard = `using UnityEditor;
using UnityEngine;

namespace MovementAnimsetClone.Editor
{
    public static class AnimationSetupWizard
    {
        [MenuItem("Tools/Movement Animset Clone/Setup Humanoid Rigs")]
        public static void SetupAll()
        {
            var guids = AssetDatabase.FindAssets("t:Model", new[] { "Assets/Animations" });
            int configured = 0;

            foreach (var guid in guids)
            {
                var path = AssetDatabase.GUIDToAssetPath(guid);
                var importer = AssetImporter.GetAtPath(path) as ModelImporter;
                if (importer == null) continue;

                importer.animationType = ModelImporterAnimationType.Human;
                importer.avatarSetup = ModelImporterAvatarSetup.CreateFromThisModel;
                importer.SaveAndReimport();
                configured++;
            }

            Debug.Log($"Zkonfigurováno {configured} modelů jako Humanoid.");
        }
    }
}
`;

  const packageJson = JSON.stringify(
    {
      name: config.packageName,
      version: config.packageVersion,
      displayName: config.displayName,
      description: 'Humanoid locomotion controller s root-motion animacemi bez PlayMakeru.',
      unity: config.unityVersion,
      keywords: ['animation', 'humanoid', 'root motion', 'controller'],
      author: { name: config.authorName },
      dependencies: {},
    },
    null,
    2
  );

  const controllerBlueprint = `# Blueprint Animator Controlleru: HumanoidLocomotion.controller
# Nastavte v Unity Animator okně (nebo vygenerujte přes AnimatorController.CreateAnimatorControllerAtPath).

parameters:
  - name: Speed
    type: Float
    default: 0.0
    range: "0..1 (normalizovaná rychlost)"
  - name: Direction
    type: Float
    default: 0.0
    range: "-1..1 (strafe osa)"
  - name: IsGrounded
    type: Bool
    default: true
  - name: IsCrouching
    type: Bool
    default: false
  - name: Jump
    type: Trigger
  - name: Interact
    type: Trigger
  - name: Attack
    type: Trigger

states:
  Locomotion:
    type: BlendTree2DFreeformDirectional
    transitionDuration: ${config.transitionDuration.toFixed(2)}
    hasExitTime: false
    motions:
${ANIMATION_CLIPS.filter((c) => c.blendNode)
  .map(
    (c) =>
      `      - clip: "${c.name}"\n        pos: [${c.blendNode!.x}, ${c.blendNode!.y}]\n        loop: ${c.loopTime}\n        bakeIntoPose: ${c.bakeIntoPosePosition}`
  )
  .join('\n')}
  CrouchBlend:
    type: BlendTree1D
    transitions:
      - to: Locomotion
        condition: "IsCrouching == false"
        duration: ${config.transitionDuration.toFixed(2)}
  Jump:
    next: Fall
    trigger: Jump
  Fall:
    next: Land
    condition: "IsGrounded == true"
  Land:
    next: Locomotion
    hasExitTime: true
  Interact:
    next: Locomotion
    trigger: Interact
    hasExitTime: true
  Attack:
    next: Locomotion
    trigger: Attack
    hasExitTime: true
`;

  const readme = `# ${config.displayName}

Verze: ${config.packageVersion}  
Balíček: \`${config.packageName}\`  
Podporovaná Unity verze: ${config.unityVersion}+  
Autor: ${config.authorName}

## Přehled

Soběstačný Unity balíček nahrazující **Movement Animset Pro** v čistém C# a nativním Animatoru – bez PlayMakeru a bez externích závislostí.

## Instalace

1. Rozbalte tento balíček do složky \`Packages/${config.packageName}/\` (embedded package).
2. V Unity spusťte **Tools → Movement Animset Clone → Setup Humanoid Rigs** pro hromadnou konfiguraci Humanoid avatarů ve složce \`Assets/Animations\`.
3. Přetáhněte \`MovementController\` na humanoidní postavu a klikněte na **Doplnit komponenty** v Inspectoru.
4. Napojte \`CameraFollow\` na hlavní kameru a nastavte \`target\`.

## Aktuální výchozí parametry

- \`walkSpeed\`: ${config.walkSpeed.toFixed(2)} m/s
- \`runSpeed\`: ${config.runSpeed.toFixed(2)} m/s
- \`crouchSpeed\`: ${config.crouchSpeed.toFixed(2)} m/s
- \`rotationSpeed\`: ${config.rotationSpeed.toFixed(1)}
- \`gravity\`: ${config.gravity.toFixed(1)} m/s²
- \`jumpHeight\`: ${config.jumpHeight.toFixed(2)} m
- \`useRootMotion\`: ${config.applyRootMotion ? 'true' : 'false'}
- \`transitionDuration\`: ${config.transitionDuration.toFixed(2)} s

## Ovládání v Demo scéně

- **WASD / Šipky**: 8směrný pohyb
- **Shift**: Běh
- **C**: Podřep (toggle)
- **Mezerník**: Skok
- **E**: Interakce (dveře, páka, tlačítko, bedna)
- **F**: Útok (levý/pravý direkt)

## Seznam klipů (${ANIMATION_CLIPS.length})

${ANIMATION_CLIPS.map(
  (c) =>
    `- **${c.name}** (${c.category}) — Loop: ${c.loopTime ? 'Ano' : 'Ne'}, Bake Into Pose: ${c.bakeIntoPosePosition ? 'Ano' : 'Ne'}`
).join('\n')}
`;

  return [
    {
      path: 'Runtime/Scripts/MovementController.cs',
      folder: 'Runtime/Scripts',
      name: 'MovementController.cs',
      language: 'csharp',
      description: 'Jádro – čte input, řídí Animator a aplikuje root motion přes OnAnimatorMove.',
      content: movementController,
    },
    {
      path: 'Runtime/Scripts/GroundDetector.cs',
      folder: 'Runtime/Scripts',
      name: 'GroundDetector.cs',
      language: 'csharp',
      description: 'SphereCast detekce země s gizmem pro Editor.',
      content: groundDetector,
    },
    {
      path: 'Runtime/Scripts/InteractionSystem.cs',
      folder: 'Runtime/Scripts',
      name: 'InteractionSystem.cs',
      language: 'csharp',
      description: 'Proximity & raycast interakce klávesou (E) pro všechny akční stanice.',
      content: interactionSystem,
    },
    {
      path: 'Runtime/Scripts/InteractableTrigger.cs',
      folder: 'Runtime/Scripts',
      name: 'InteractableTrigger.cs',
      language: 'csharp',
      description: 'Komponenta pro jednotlivé objekty s poloměrem interakce, textem akce a triggerem.',
      content: interactableTrigger,
    },
    {
      path: 'Runtime/Scripts/CameraFollow.cs',
      folder: 'Runtime/Scripts',
      name: 'CameraFollow.cs',
      language: 'csharp',
      description: 'Exponenciálně tlumená follow kamera.',
      content: cameraFollow,
    },
    {
      path: 'Runtime/Scripts/AnimationEventRelay.cs',
      folder: 'Runtime/Scripts',
      name: 'AnimationEventRelay.cs',
      language: 'csharp',
      description: 'Přeposílání AnimationEventů do C# událostí.',
      content: eventRelay,
    },
    {
      path: 'Editor/MovementControllerEditor.cs',
      folder: 'Editor',
      name: 'MovementControllerEditor.cs',
      language: 'csharp',
      description: 'Vlastní Inspector s tlačítkem pro auto-doplnění komponent.',
      content: controllerEditor,
    },
    {
      path: 'Editor/AnimationSetupWizard.cs',
      folder: 'Editor',
      name: 'AnimationSetupWizard.cs',
      language: 'csharp',
      description: 'Hromadný wizard pro nastavení Humanoid rigů ve složce Assets/Animations.',
      content: setupWizard,
    },
    {
      path: 'Runtime/Animator/HumanoidLocomotion.yaml',
      folder: 'Runtime/Animator',
      name: 'HumanoidLocomotion.yaml',
      language: 'yaml',
      description: 'Struktura parametrů, 2D Freeform Directional Blend Tree a přechodů.',
      content: controllerBlueprint,
    },
    {
      path: 'package.json',
      folder: '',
      name: 'package.json',
      language: 'json',
      description: 'Manifest Unity Package Manageru (UPM).',
      content: packageJson,
    },
    {
      path: 'Documentation/README.md',
      folder: 'Documentation',
      name: 'README.md',
      language: 'markdown',
      description: 'Návod k importu, ovládání a seznam všech animací.',
      content: readme,
    },
  ];
}

export async function downloadUnityPackageZip(config: MovementConfig): Promise<void> {
  const zip = new JSZip();
  const rootFolder = zip.folder(config.packageName) ?? zip;
  const files = generateUnityPackageFiles(config);

  for (const file of files) {
    rootFolder.file(file.path, file.content);
  }
  rootFolder.file(
    'Samples~/DemoScene-README.txt',
    'Sem vložte scénu DemoScene.unity obsahující: rovnou plochu, schody, rampu, zvednutou plošinu a interaktivní objekty.'
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${config.packageName}-${config.packageVersion}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
