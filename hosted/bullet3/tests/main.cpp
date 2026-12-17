// Drops a ball on the ground and checks where it comes to rest: collision detection, the
// constraint solver and the integration of Bullet all have to work for it to stop there.

#include <bullet3/bullet3.h>

#include <cmath>
#include <cstdio>

int main()
{
    btDefaultCollisionConfiguration configuration;
    btCollisionDispatcher dispatcher (&configuration);
    btDbvtBroadphase broadphase;
    btSequentialImpulseConstraintSolver solver;
    btDiscreteDynamicsWorld world (&dispatcher, &broadphase, &solver, &configuration);

    world.setGravity (btVector3 (0, btScalar (-9.81), 0));

    btStaticPlaneShape groundShape (btVector3 (0, 1, 0), 0);
    btDefaultMotionState groundMotion;
    btRigidBody ground (btRigidBody::btRigidBodyConstructionInfo (0, &groundMotion, &groundShape));
    world.addRigidBody (&ground);

    const btScalar radius = btScalar (0.5);
    const btScalar mass = 1;

    btSphereShape ballShape (radius);
    btDefaultMotionState ballMotion (btTransform (btQuaternion::getIdentity(), btVector3 (0, 10, 0)));
    btVector3 inertia (0, 0, 0);
    ballShape.calculateLocalInertia (mass, inertia);

    btRigidBody ball (btRigidBody::btRigidBodyConstructionInfo (mass, &ballMotion, &ballShape, inertia));
    world.addRigidBody (&ball);

    // Five seconds: the ball falls for about one and a half, bounces and settles
    for (int step = 0; step < 300; ++step)
        world.stepSimulation (btScalar (1.0 / 60.0), 0);

    btTransform transform;
    ballMotion.getWorldTransform (transform);

    const auto height = static_cast<double> (transform.getOrigin().getY());
    const auto speed = static_cast<double> (ball.getLinearVelocity().length());

    world.removeRigidBody (&ball);
    world.removeRigidBody (&ground);

    std::printf ("Bullet %d: the ball rests at %.3f with a speed of %.3f\n", btGetVersion(), height, speed);

    const auto isAtRest = std::abs (height - static_cast<double> (radius)) < 0.05 && speed < 0.05;
    return isAtRest ? 0 : 1;
}
