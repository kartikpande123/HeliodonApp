import { ref, set } from "firebase/database";
import { ChevronRight, Cog, Crosshair, ShieldAlert } from "lucide-react-native";
import { useEffect, useRef } from "react";
import {
  Alert,
  Animated,
  Easing,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { db } from "../db/firebase";

const GOLD = "#f2b53a";
const NAVY = "#0b1f3a";
const STOP_RED = "#dc2626";
const STAGE = 168;

const COMET = Array.from({ length: 20 }, (_, i) => i);
const TICKS = Array.from({ length: 36 }, (_, i) => i);
const CHEVRONS = [0, 1, 2, 3, 4];

// Emergency stop: same Firebase write as the other screens
const triggerEmergencyStop = async () => {
  try {
    await set(ref(db, "Emergency"), {
      stop: true,
      timestamp: new Date().toISOString(),
    });
    Alert.alert("Emergency Stop", "Stop signal sent to the machine.");
  } catch (error) {
    console.error("Failed to trigger emergency stop:", error);
    Alert.alert("Error", "Could not send emergency stop signal.");
  }
};

const confirmEmergencyStop = () =>
  Alert.alert(
    "EMERGENCY STOP",
    "Are you sure you want to immediately halt all motor operations?",
    [
      { text: "Cancel", style: "cancel" },
      { text: "STOP NOW", style: "destructive", onPress: triggerEmergencyStop },
    ],
  );

const DeviceMovingPopup = ({ visible }: { visible: boolean }) => {
  const enter = useRef(new Animated.Value(0)).current;
  const reveal = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;
  const gear = useRef(new Animated.Value(0)).current;
  const dial = useRef(new Animated.Value(0)).current;
  const flow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    [enter, reveal, orbit, gear, dial, flow].forEach((v) => v.setValue(0));

    const timing = (
      value: Animated.Value,
      duration: number,
      easing = Easing.linear,
    ) =>
      Animated.timing(value, {
        toValue: 1,
        duration,
        easing,
        useNativeDriver: true,
      });

    const animations = [
      Animated.spring(enter, {
        toValue: 1,
        friction: 7,
        tension: 60,
        useNativeDriver: true,
      }),
      timing(reveal, 900, Easing.out(Easing.cubic)),
      Animated.loop(timing(orbit, 1700, Easing.bezier(0.45, 0.2, 0.55, 0.8))),
      Animated.loop(timing(gear, 4000)),
      Animated.loop(timing(dial, 14000)),
      Animated.loop(timing(flow, 1400)),
    ];
    animations.forEach((a) => a.start());
    return () => animations.forEach((a) => a.stop());
  }, [visible, enter, reveal, orbit, gear, dial, flow]);

  const turn = (value: Animated.Value, to = "360deg") =>
    value.interpolate({ inputRange: [0, 1], outputRange: ["0deg", to] });

  // Each block slides up a little after the one before it
  const stagger = (start: number) => {
    const range = {
      inputRange: [start, start + 0.4],
      extrapolate: "clamp" as const,
    };
    return {
      opacity: reveal.interpolate({ ...range, outputRange: [0, 1] }),
      transform: [
        { translateY: reveal.interpolate({ ...range, outputRange: [14, 0] }) },
      ],
    };
  };

  const breathe = (from: number, to: number) =>
    flow.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [from, to, from],
    });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {}} // block hardware back
    >
      <View style={s.backdrop}>
        <Animated.View
          accessibilityViewIsModal
          accessibilityLiveRegion="polite"
          style={[
            s.card,
            {
              opacity: enter.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 1],
                extrapolate: "clamp",
              }),
              transform: [
                {
                  translateY: enter.interpolate({
                    inputRange: [0, 1],
                    outputRange: [70, 0],
                  }),
                },
                {
                  scale: enter.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.85, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={s.stage}>
            <Animated.View
              style={[s.layer, { transform: [{ rotate: turn(dial) }] }]}
            >
              {TICKS.map((i) => (
                <View
                  key={i}
                  style={[s.spoke, { transform: [{ rotate: `${i * 10}deg` }] }]}
                >
                  <View style={s.tick} />
                </View>
              ))}
            </Animated.View>

            <Animated.View
              style={[s.layer, { transform: [{ rotate: turn(orbit) }] }]}
            >
              {COMET.map((i) => (
                <View
                  key={i}
                  style={[s.spoke, { transform: [{ rotate: `${-i * 8}deg` }] }]}
                >
                  <View
                    style={[
                      s.comet,
                      {
                        opacity: 1 - i / COMET.length,
                        transform: [{ scale: 1 - i / 30 }],
                      },
                    ]}
                  />
                </View>
              ))}
            </Animated.View>

            <Animated.View
              style={[s.glow, { transform: [{ scale: breathe(0.9, 1.15) }] }]}
            />
            <View style={s.core}>
              <Animated.View style={{ transform: [{ rotate: turn(gear) }] }}>
                <Cog size={44} color={GOLD} strokeWidth={1.6} />
              </Animated.View>
            </View>
          </View>

          <Animated.View style={[s.block, stagger(0.15)]}>
            <Text style={s.title}>Device Moving</Text>
            <Text style={s.sub}>
              Please wait — the machine is moving to the target position.
            </Text>
          </Animated.View>

          <Animated.View
            style={[s.rail, stagger(0.35)]}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Moving to target"
          >
            {CHEVRONS.map((i) => {
              const phase = Animated.modulo(
                Animated.add(flow, 1 - i * 0.14),
                1,
              );
              return (
                <Animated.View
                  key={i}
                  style={{
                    opacity: phase.interpolate({
                      inputRange: [0, 0.2, 0.5, 1],
                      outputRange: [0.18, 1, 0.18, 0.18],
                    }),
                  }}
                >
                  <ChevronRight size={24} color={GOLD} strokeWidth={3} />
                </Animated.View>
              );
            })}
            <Animated.View
              style={[s.target, { transform: [{ scale: breathe(1, 1.2) }] }]}
            >
              <Crosshair size={26} color="#fff" />
            </Animated.View>
          </Animated.View>

          {/* Not animated in, so it can be pressed as soon as the popup opens */}
          <TouchableOpacity
            style={s.stopBtn}
            onPress={confirmEmergencyStop}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Emergency Stop"
          >
            <ShieldAlert size={20} color="#fff" strokeWidth={2.4} />
            <Text style={s.stopText}>Emergency Stop</Text>
          </TouchableOpacity>

          <Animated.Text style={[s.hint, stagger(0.55)]}>
            This will close automatically when movement completes.
          </Animated.Text>
        </Animated.View>
      </View>
    </Modal>
  );
};

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(2,7,18,0.85)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: NAVY,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: "rgba(242,181,58,0.35)",
    paddingVertical: 28,
    paddingHorizontal: 22,
    alignItems: "center",
    elevation: 20,
    shadowColor: GOLD,
    shadowOpacity: 0.25,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 0 },
  },
  stage: {
    width: STAGE,
    height: STAGE,
    alignItems: "center",
    justifyContent: "center",
  },
  layer: { position: "absolute", width: STAGE, height: STAGE },
  spoke: {
    position: "absolute",
    width: STAGE,
    height: STAGE,
    alignItems: "center",
  },
  tick: {
    width: 2,
    height: 7,
    borderRadius: 1,
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  comet: {
    marginTop: 17,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: GOLD,
  },
  glow: {
    position: "absolute",
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: "rgba(242,181,58,0.13)",
  },
  core: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#132c50",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  block: { alignItems: "center", marginTop: 20 },
  title: { fontSize: 23, fontWeight: "800", color: "#fff", letterSpacing: 0.3 },
  sub: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    color: "#b6c3d8",
    textAlign: "center",
  },
  rail: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  target: { marginLeft: 12 },
  stopBtn: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: STOP_RED,
    borderWidth: 2,
    borderColor: "#f87171",
  },
  stopText: {
    fontSize: 16,
    fontWeight: "900",
    color: "#fff",
    letterSpacing: 0.4,
  },
  hint: { marginTop: 16, fontSize: 11, color: "#8494ad", textAlign: "center" },
});

export default DeviceMovingPopup;
