import { Layers, Sun } from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Text, TouchableOpacity, View } from "react-native";
import { GOLD, MUTED, styles } from "./LocationAndTimeStyles";

export type SimulationMode = "one" | "multiple";

type Props = {
  value: SimulationMode;
  onChange: (mode: SimulationMode) => void;
};

const OPTIONS: {
  key: SimulationMode;
  label: string;
  icon: (color: string) => React.ReactNode;
}[] = [
  {
    key: "one",
    label: "Single Simulation",
    icon: (c) => <Sun size={14} color={c} />,
  },
  {
    key: "multiple",
    label: "Multiple Simulation",
    icon: (c) => <Layers size={14} color={c} />,
  },
];

const SimulationToggle = ({ value, onChange }: Props) => {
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
            onPress={() => onChange(o.key)}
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
