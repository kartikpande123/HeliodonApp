import { useRouter } from "expo-router";
import { Clock, Layers, Sun } from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Text, TouchableOpacity, View } from "react-native";
import { GOLD, MUTED, styles } from "./LocationAndTimeStyles";

export type SimulationMode = "one" | "multiple" | "time";

type Props = {
  value: SimulationMode;
  onChange: (mode: SimulationMode) => void;
};

// Short labels so all three fit on a phone without being cut off
const OPTIONS: {
  key: SimulationMode;
  label: string;
  icon: (color: string) => React.ReactNode;
}[] = [
  {
    key: "one",
    label: "Single",
    icon: (c) => <Sun size={14} color={c} />,
  },
  {
    key: "multiple",
    label: "Multiple",
    icon: (c) => <Layers size={14} color={c} />,
  },
  {
    key: "time",
    label: "Time",
    icon: (c) => <Clock size={14} color={c} />,
  },
];

// Route of the Time Simulation screen (file: src/app/timeSimulate.tsx)
const TIME_ROUTE = "/timeSimulate";

const SimulationToggle = ({ value, onChange }: Props) => {
  const router = useRouter();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const idx = Math.max(
    0,
    OPTIONS.findIndex((o) => o.key === value),
  );
  const segW = w > 0 ? (w - 8) / OPTIONS.length : 0;

  useEffect(() => {
    if (!segW) return;
    Animated.spring(x, {
      toValue: idx * segW,
      speed: 16,
      bounciness: 5,
      useNativeDriver: true,
    }).start();
  }, [idx, segW]);

  return (
    <View
      style={[styles.segmentedControl, { marginBottom: 16 }]}
      onLayout={(e) => setW(e.nativeEvent.layout.width - 2)}
    >
      {segW > 0 && (
        <Animated.View
          style={[
            styles.segmentThumb,
            { width: segW, transform: [{ translateX: x }] },
          ]}
        />
      )}
      {OPTIONS.map((o) => {
        const active = o.key === value;
        return (
          <TouchableOpacity
            key={o.key}
            style={styles.segmentBtn}
            activeOpacity={0.8}
            onPress={() => {
              // "Time" opens its own screen; the toggle keeps its old mode
              if (o.key === "time") {
                router.push(TIME_ROUTE as any);
                return;
              }
              onChange(o.key);
            }}
          >
            {o.icon(active ? GOLD : MUTED)}
            <Text
              numberOfLines={1}
              style={[styles.segmentText, active && styles.segmentTextActive]}
            >
              {o.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

export default SimulationToggle;
