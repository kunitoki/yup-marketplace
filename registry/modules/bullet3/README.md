# bullet3

[Bullet 3](https://github.com/bulletphysics/bullet3), the real-time collision
detection and rigid body dynamics library, as a module of
[YUP](https://github.com/kunitoki/yup).

```sh
yup add bullet3
```

The module has no dependency: it adds Bullet to a target, and nothing of YUP.

```cpp
#include <bullet3/bullet3.h>

btDefaultCollisionConfiguration configuration;
btCollisionDispatcher dispatcher (&configuration);
btDbvtBroadphase broadphase;
btSequentialImpulseConstraintSolver solver;
btDiscreteDynamicsWorld world (&dispatcher, &broadphase, &solver, &configuration);

world.setGravity (btVector3 (0, -9.81f, 0));

btSphereShape shape (0.5f);
btDefaultMotionState motion (btTransform (btQuaternion::getIdentity(), btVector3 (0, 10, 0)));
btVector3 inertia (0, 0, 0);
shape.calculateLocalInertia (1.0f, inertia);

btRigidBody ball (btRigidBody::btRigidBodyConstructionInfo (1.0f, &motion, &shape, inertia));
world.addRigidBody (&ball);

world.stepSimulation (1.0f / 60.0f);

world.removeRigidBody (&ball);
```

The header of the module is `btBulletDynamicsCommon.h`. Every other header of
Bullet is included as Bullet names it, such as
`<BulletCollision/CollisionShapes/btHeightfieldTerrainShape.h>`.

## What is in it

The sources of the tag `3.25` of Bullet
(`2c204c49e56ed15ec5fcfa71d199ab6d6570b3f5`) are in `bullet/`: three of
its libraries, with the headers and the sources of each and nothing else.

| Library | Has |
| --- | --- |
| `LinearMath` | Vectors, matrices, transforms, containers, the task scheduler. |
| `BulletCollision` | Broadphase and narrowphase collision detection, collision shapes, GImpact. |
| `BulletDynamics` | Rigid bodies, constraints and their solvers, vehicles, character controllers, Featherstone multibodies. |

Each is compiled as one file, the way Bullet does with its `bt*All.cpp`.
The only change to Bullet is in `btBulletCollisionAll.cpp`: it undefines
`MAX_ITERATIONS` after each source that defines it, preserving both limits.

Soft bodies (`BulletSoftBody`), inverse dynamics, the OpenCL pipeline
(`Bullet3*`) and the examples of Bullet are not part of the module.

The sources are in the module, and not fetched when a project is configured, so
that the hash of a version of the module covers every line that is compiled, and
a build needs nothing else from the network.

Bullet is built with its defaults: single precision (`btScalar` is `float`) and
no multithreading. `BT_USE_DOUBLE_PRECISION` and `BT_THREADSAFE` are definitions
of Bullet that every file including it has to agree on: set them on the target,
with `DEFINITIONS` of `yup_standalone_app` or `yup_audio_plugin`.

## Tests

`tests/` drops a ball on the ground and checks where it comes to rest. It is
built and run by the project of the repository of the module:

```sh
yup test
```

## Versions

The version of the module is the one of Bullet, with a last number for the
changes of the module itself: `3.25.0` is Bullet 3.25.

## License

Bullet is under the zlib license, which is the `LICENSE` file of the module.
Its authors are listed in `bullet/AUTHORS.txt`.
