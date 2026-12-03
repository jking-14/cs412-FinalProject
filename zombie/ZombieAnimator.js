// zombie/ZombieAnimator.js — class ZombieAnimator (plays and blends clips on a rig)
//
// Part of the zombie package (one file per class). See ZombieConfig.js for
// the load order.
//
// Every frame the animator:
//   1. advances the clip time by dt * speed,
//   2. samples the clip (ZombieClip.sample -> one quaternion per joint plus
//      the root offset),
//   3. if a cross-fade is running, samples the previous clip too and SLERPs
//      from the old pose to the new one,
//   4. writes the result into the zombie's joints (Zombie.applyPose), which
//      turns every quaternion back into the Transform's Euler angles.
//
// Joints a clip has no track for are put back to the rest pose, so
// switching from a clip that moves the head to one that doesn't won't leave
// the head stuck where it was.
//
class ZombieAnimator {
    constructor(rig) {
        this.rig = rig;
        this.clip = null;
        this.time = 0;
        this.speed = 1;
        this.paused = false;
        this.onFinished = null;      // callback for non-looping clips

        // Cross-fade state.
        this.prevClip = null;
        this.prevTime = 0;
        this.fadeTime = 0;
        this.fadeDuration = 0;
    }

    // opts: fade (seconds to blend from the current clip, default 0.25),
    //       speed, time (start time), onFinished
    play(clip, opts) {
        opts = opts || {};
        var fade = opts.fade !== undefined ? opts.fade : 0.25;
        if (this.clip && fade > 0) {
            this.prevClip = this.clip;
            this.prevTime = this.time;
            this.fadeTime = 0;
            this.fadeDuration = fade;
        } else {
            this.prevClip = null;
        }
        this.clip = clip;
        this.time = opts.time || 0;
        if (opts.speed !== undefined) this.speed = opts.speed;
        this.onFinished = opts.onFinished || null;
        this.paused = false;
        this.update(0);
        return this;
    }

    stop() {
        this.clip = null;
        this.prevClip = null;
        return this;
    }

    setTime(t) { this.time = t; this.update(0); return this; }

    update(dt) {
        if (!this.clip) return this;
        var step = this.paused ? 0 : dt * this.speed;
        this.time += step;

        if (!this.clip.loop && this.time >= this.clip.duration) {
            this.time = this.clip.duration;
            if (this.onFinished) {
                var cb = this.onFinished;
                this.onFinished = null;
                cb(this.clip);
            }
        }

        var pose = this.clip.sample(this.time);

        if (this.prevClip) {
            this.prevTime += step;
            this.fadeTime += Math.abs(step);
            var w = Math.min(1, this.fadeTime / this.fadeDuration);
            var old = this.prevClip.sample(this.prevTime);
            pose = ZombieAnimator.blend(old, pose, w);
            if (w >= 1) this.prevClip = null;
        }

        // Joints without a track go back to rest (identity).
        var rot = pose.rotations;
        var names = this.rig.jointNames();
        for (var i = 0; i < names.length; i++) {
            if (!rot[names[i]]) rot[names[i]] = ZB.quat.identity();
        }
        if (!pose.root) pose.root = [0, 0, 0];

        this.rig.applyPose(pose);
        return this;
    }

    // Blend two sampled poses: w = 0 gives a, w = 1 gives b.
    static blend(a, b, w) {
        var out = { rotations: {}, root: null };
        var I = ZB.quat.identity();
        var names = {};
        for (var n in a.rotations) names[n] = true;
        for (var m in b.rotations) names[m] = true;
        for (var name in names) {
            out.rotations[name] = ZB.quat.slerp(a.rotations[name] || I, b.rotations[name] || I, w);
        }
        out.root = ZB.vec.lerp(a.root || [0, 0, 0], b.root || [0, 0, 0], w);
        return out;
    }
}
