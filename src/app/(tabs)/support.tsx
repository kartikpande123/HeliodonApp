import { StatusBar } from "expo-status-bar";
import {
  BookOpen,
  ChevronRight,
  Globe,
  Headphones,
  Mail,
  MessageCircle,
  Phone,
  Sparkles,
} from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import UserManual from "../../components/userManual"; // adjust path if needed

// ─── Theme (matches LocationAndTime) ────────────────────────────────────────
const NAVY = "#0b1428";
const NAVY_SOFT = "#16233f";
const GOLD = "#f2b53a";
const GOLD_DARK = "#c48a14";
const GOLD_TINT = "#fff8e6";
const PAGE_BG = "#f3f5fa";
const BORDER = "#e3e8f1";
const INK = "#0f172a";
const MUTED = "#64748b";

type Company = {
  name: string;
  tagline: string;
  phone: string;
  email: string;
  whatsapp: string;
  website: string;
};

const COMPANIES: Company[] = [
  {
    name: "Dimensify3D",
    tagline: "3D Printing & Design Solutions",
    phone: "9019303569",
    email: "print.dimensify3d@gmail.com",
    whatsapp: "9019303569",
    website: "https://dimensify3d.in/",
  },
  {
    name: "AK Software Developers",
    tagline: "Custom Software & App Development",
    phone: "7022852377",
    email: "aksoftwaredevelopers@gmail.com",
    whatsapp: "7022852377",
    website: "https://aksoftwareco.in/",
  },
];

const openURL = async (url: string) => {
  try {
    const supported = await Linking.canOpenURL(url);
    if (supported) {
      await Linking.openURL(url);
    }
  } catch (error) {
    console.error("Failed to open URL:", error);
  }
};

// ─── Animated Contact Row ───────────────────────────────────────────────────
const ContactRow = ({
  icon,
  label,
  value,
  onPress,
  delay,
  showDivider,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  onPress: () => void;
  delay: number;
  showDivider?: boolean;
}) => {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 400,
        delay: delay,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 400,
        delay: delay,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [delay, opacity, translateY]);

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.97,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      friction: 4,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <TouchableOpacity
          style={styles.contactRow}
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          activeOpacity={0.7}
        >
          <View style={styles.contactIconWrap}>{icon}</View>
          <View style={styles.contactTextWrap}>
            <Text style={styles.contactLabel}>{label}</Text>
            <Text style={styles.contactValue}>{value}</Text>
          </View>
          <ChevronRight size={16} color="#cbd5e1" />
        </TouchableOpacity>
        {showDivider && <View style={styles.rowDivider} />}
      </Animated.View>
    </Animated.View>
  );
};

// ─── Quick action chip in the header ───────────────────────────────────────
const QuickChip = ({
  icon,
  label,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
}) => {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: true }).start();
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity
        style={styles.chip}
        activeOpacity={0.85}
        onPress={onPress}
        onPressIn={() => to(0.95)}
        onPressOut={() => to(1)}
      >
        <View style={styles.chipIconWrap}>{icon}</View>
        <Text style={styles.chipText}>{label}</Text>
        <ChevronRight size={16} color={NAVY} />
      </TouchableOpacity>
    </Animated.View>
  );
};

// ─── Animated Company Card ──────────────────────────────────────────────────
const CompanyCard = ({
  company,
  index,
}: {
  company: Company;
  index: number;
}) => {
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardTranslateY = useRef(new Animated.Value(30)).current;
  const hairline = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 600,
        delay: index * 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(cardTranslateY, {
        toValue: 0,
        duration: 600,
        delay: index * 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(hairline, {
        toValue: 1,
        duration: 700,
        delay: index * 200 + 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();
  }, [index, cardOpacity, cardTranslateY, hairline]);

  const hairlineWidth = hairline.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  return (
    <Animated.View
      style={[
        styles.card,
        { opacity: cardOpacity, transform: [{ translateY: cardTranslateY }] },
      ]}
    >
      {/* animated top hairline */}
      <Animated.View style={[styles.hairline, { width: hairlineWidth }]} />

      <View style={styles.cardHeader}>
        <View style={styles.titleBadge}>
          <Globe size={18} color={GOLD} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.companyName}>{company.name}</Text>
          <Text style={styles.companyTagline}>{company.tagline}</Text>
        </View>
      </View>

      <View style={styles.divider} />

      <ContactRow
        icon={<Phone size={18} color={GOLD_DARK} />}
        label="Call"
        value={`+91 ${company.phone}`}
        onPress={() => openURL(`tel:+91${company.phone}`)}
        delay={index * 200 + 200}
        showDivider
      />

      <ContactRow
        icon={<Mail size={18} color={GOLD_DARK} />}
        label="Email"
        value={company.email}
        onPress={() => openURL(`mailto:${company.email}`)}
        delay={index * 200 + 300}
        showDivider
      />

      <ContactRow
        icon={<MessageCircle size={18} color={GOLD_DARK} />}
        label="WhatsApp"
        value={`+91 ${company.whatsapp}`}
        onPress={() =>
          openURL(`https://wa.me/91${company.whatsapp}?text=Hi%20there!`)
        }
        delay={index * 200 + 400}
        showDivider
      />

      <ContactRow
        icon={<Globe size={18} color={GOLD_DARK} />}
        label="Website"
        value={company.website.replace("https://", "").replace("/", "")}
        onPress={() => openURL(company.website)}
        delay={index * 200 + 500}
      />
    </Animated.View>
  );
};

// ─── Main Screen ────────────────────────────────────────────────────────────
const Support = () => {
  const [manualOpen, setManualOpen] = useState(false);
  const introOpacity = useRef(new Animated.Value(0)).current;
  const introTranslateY = useRef(new Animated.Value(-16)).current;
  const titleShift = useRef(new Animated.Value(12)).current;
  const subtitleShift = useRef(new Animated.Value(12)).current;
  const chipsShift = useRef(new Animated.Value(12)).current;
  const badgePulse = useRef(new Animated.Value(0)).current;
  const badgeRing = useRef(new Animated.Value(0)).current;
  const footerLine = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // main entrance
    Animated.parallel([
      Animated.timing(introOpacity, {
        toValue: 1,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(introTranslateY, {
        toValue: 0,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    // staggered text + chips
    Animated.stagger(90, [
      Animated.timing(titleShift, {
        toValue: 0,
        duration: 420,
        delay: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(subtitleShift, {
        toValue: 0,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(chipsShift, {
        toValue: 0,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    // pulsing support badge (infinite)
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(badgePulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(badgePulse, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();

    // expanding ring behind the badge
    const ring = Animated.loop(
      Animated.sequence([
        Animated.timing(badgeRing, {
          toValue: 1,
          duration: 1600,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(badgeRing, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    ring.start();

    // footer line grow
    Animated.timing(footerLine, {
      toValue: 1,
      duration: 700,
      delay: 600,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();

    return () => {
      pulse.stop();
      ring.stop();
    };
  }, []);

  const ringScale = badgeRing.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 2.1],
  });
  const ringOpacity = badgeRing.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0],
  });
  const badgeScale = badgePulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.08],
  });
  const footerLineWidth = footerLine.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  return (
    <SafeAreaView style={styles.page} edges={["bottom"]}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.pageContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Hero Header (Plain Navy) ── */}
        <Animated.View
          style={[
            styles.hero,
            {
              opacity: introOpacity,
              transform: [{ translateY: introTranslateY }],
            },
          ]}
        >
          {/* pulsing support badge top-right */}
          <View style={styles.badgeWrap} pointerEvents="none">
            <Animated.View
              style={[
                styles.badgeRing,
                {
                  opacity: ringOpacity,
                  transform: [{ scale: ringScale }],
                },
              ]}
            />
            <Animated.View
              style={[styles.badge, { transform: [{ scale: badgeScale }] }]}
            >
              <Headphones size={18} color={GOLD} />
            </Animated.View>
          </View>

          <Animated.View style={{ transform: [{ translateY: titleShift }] }}>
            <Text style={styles.heroEyebrow}>HELIODON SUPPORT</Text>
            <Text style={styles.heroTitle}>Support & Contact</Text>
          </Animated.View>

          <Animated.View style={{ transform: [{ translateY: subtitleShift }] }}>
            <Text style={styles.heroSubtitle}>
              Get in touch with our teams for sales, service, or technical
              assistance.
            </Text>
          </Animated.View>

          {/* Quick action chips */}
          <Animated.View
            style={[styles.chipRow, { transform: [{ translateY: chipsShift }] }]}
          >
            <QuickChip
              icon={<BookOpen size={15} color={NAVY} />}
              label="User Manual"
              onPress={() => setManualOpen(true)}
            />
          </Animated.View>
        </Animated.View>

        {/* ── Section Label ── */}
        <Animated.View
          style={[
            styles.sectionRow,
            { opacity: introOpacity, transform: [{ translateY: introTranslateY }] },
          ]}
        >
          <Sparkles size={14} color={GOLD_DARK} />
          <Text style={styles.sectionText}>OUR TEAMS</Text>
          <View style={styles.sectionLine} />
        </Animated.View>

        {COMPANIES.map((company, index) => (
          <CompanyCard key={company.name} company={company} index={index} />
        ))}

        <View style={styles.footer}>
          <Animated.View
            style={[styles.footerLine, { width: footerLineWidth }]}
          />
          <Text style={styles.footerText}>
            We're here to help you get the most out of Heliodon.
          </Text>
        </View>
      </ScrollView>

      {/* User manual popup */}
      <UserManual visible={manualOpen} onClose={() => setManualOpen(false)} />
    </SafeAreaView>
  );
};

export default Support;

// ─── Styles ────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PAGE_BG },
  // Added maxWidth and alignSelf to make it responsive on tablets
  pageContent: {
    padding: 16,
    paddingBottom: 40,
    maxWidth: 800,
    width: "100%",
    alignSelf: "center",
  },

  /* ── Hero (Plain Navy) ── */
  hero: {
    backgroundColor: NAVY,
    borderRadius: 22,
    padding: 20,
    paddingTop: 22,
    marginBottom: 22,
    overflow: "hidden",
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 8,
  },
  heroEyebrow: {
    color: GOLD,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.6,
    marginBottom: 6,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 0.2,
    marginBottom: 8,
  },
  heroSubtitle: {
    fontSize: 13,
    color: "rgba(255,255,255,0.72)",
    lineHeight: 19,
    maxWidth: "92%",
  },

  /* Pulsing badge */
  badgeWrap: {
    position: "absolute",
    top: 16,
    right: 16,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeRing: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(242,181,58,0.35)",
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(242,181,58,0.14)",
    borderWidth: 1,
    borderColor: "rgba(242,181,58,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },

  /* Quick action chip — solid gold CTA matching the User Manual theme */
  chipRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 18,
    flexWrap: "wrap",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: GOLD,
    borderBottomWidth: 3,
    borderBottomColor: GOLD_DARK,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 4,
  },
  chipIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: "rgba(11,20,40,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.3,
  },

  /* Section label */
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
    marginLeft: 4,
  },
  sectionText: {
    fontSize: 12,
    fontWeight: "800",
    color: NAVY,
    letterSpacing: 1.2,
  },
  sectionLine: {
    flex: 1,
    height: 1,
    backgroundColor: BORDER,
    marginLeft: 4,
  },

  /* Card */
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 18,
    paddingTop: 20,
    borderWidth: 1,
    borderColor: BORDER,
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
    marginBottom: 16,
    overflow: "hidden",
  },
  hairline: {
    position: "absolute",
    top: 0,
    left: 20,
    height: 3,
    borderRadius: 3,
    backgroundColor: GOLD,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  titleBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: NAVY,
    alignItems: "center",
    justifyContent: "center",
  },
  companyName: {
    fontSize: 17,
    fontWeight: "800",
    color: NAVY,
    letterSpacing: 0.2,
  },
  companyTagline: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
    fontWeight: "500",
  },
  divider: {
    height: 1,
    backgroundColor: BORDER,
    marginVertical: 14,
  },

  /* Contact Row */
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
  },
  contactIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: GOLD_TINT,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
    borderWidth: 1,
    borderColor: GOLD,
  },
  contactTextWrap: { flex: 1 },
  contactLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: GOLD_DARK,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  contactValue: {
    fontSize: 14,
    fontWeight: "600",
    color: INK,
  },
  rowDivider: {
    height: 1,
    backgroundColor: "#f1f5f9",
    marginLeft: 54,
  },

  /* Footer */
  footer: { alignItems: "center", marginTop: 8, paddingHorizontal: 12 },
  footerLine: {
    height: 3,
    borderRadius: 2,
    backgroundColor: GOLD,
    marginBottom: 12,
  },
  footerText: {
    fontSize: 12,
    color: MUTED,
    textAlign: "center",
    lineHeight: 18,
  },
});