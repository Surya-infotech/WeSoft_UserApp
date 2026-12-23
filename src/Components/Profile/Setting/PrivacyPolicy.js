import { useNavigation } from '@react-navigation/native';
import { useLayoutEffect } from 'react';
import {
    Linking,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';

const PrivacyPolicyScreen = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('privacypolicy'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const handleEmailPress = () => {
        Linking.openURL('mailto:info@savoryops.com').catch((err) =>
            console.log('Error opening mail:', err)
        );
    };

    const handleWebsitePress = () => {
        Linking.openURL('https://savoryops.com').catch((err) =>
            console.log('Error opening url:', err)
        );
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.contentContainer}
                showsVerticalScrollIndicator={false}
            >
                {/* Header Banner */}
                <View style={styles.headerCard}>
                    <View style={styles.headerBadge}>
                        <MaterialIcons name="verified-user" size={15} color="#047857" />
                        <Text style={styles.headerBadgeText}>
                            User App Data Protection & Privacy Compliance
                        </Text>
                    </View>

                    <Text style={styles.headerTitle}>
                        Privacy <Text style={styles.highlightText}>Policy</Text>
                    </Text>

                    <Text style={styles.headerSubtitle}>
                        SavoryOps is committed to uncompromising transparency, robust multi-tenant data isolation,
                        secure passwordless authentication, and protecting diner privacy across our consumer dining and food ordering mobile application.
                    </Text>

                    <View style={styles.metaRow}>
                        <View style={styles.metaPill}>
                            <Text style={styles.metaLabel}>Effective Date: </Text>
                            <Text style={styles.metaValue}>March 1, 2026</Text>
                        </View>
                        <View style={styles.metaPill}>
                            <Text style={styles.metaLabel}>Version: </Text>
                            <Text style={styles.metaValue}>2.4.0 (User App)</Text>
                        </View>
                        <View style={styles.metaPill}>
                            <Text style={styles.metaLabel}>Compliance: </Text>
                            <Text style={styles.metaValue}>Global DPDP, GDPR, CCPA/CPRA</Text>
                        </View>
                        <View style={styles.metaPill}>
                            <Text style={styles.metaLabel}>Hosting: </Text>
                            <Text style={styles.metaValue}>Amazon Web Services (AWS)</Text>
                        </View>
                    </View>
                </View>

                {/* Section 1 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="restaurant" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>1. Application Scope & Overview</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        This Privacy Policy governs the collection, processing, storage, and protection of data within the{' '}
                        <Text style={styles.boldText}>SavoryOps: Dine & Food Order</Text> mobile application (&ldquo;UserApp&rdquo;) operated by SavoryOps Technologies (&ldquo;SavoryOps&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;) and accessible at{' '}
                        <Text style={styles.linkText} onPress={handleWebsitePress}>https://savoryops.com</Text>.
                    </Text>

                    <Text style={styles.paragraph}>
                        Our UserApp enables diners and restaurant customers to discover restaurant branches, browse menus, customize dishes, scan table QR codes for self-ordering, manage delivery addresses, track live order statuses, and receive digital receipts.
                    </Text>

                    <View style={styles.gridContainer}>
                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, { backgroundColor: '#DCFCE7' }]}>
                                    <Text style={[styles.cardTagText, { color: '#15803D' }]}>Diners & Guests</Text>
                                </View>
                                <Text style={styles.cardTitle}>Contactless Table Ordering</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Instant QR-code table ordering, customized dish modifiers (spice level, toppings, dietary tags), bill splitting, and live order status tracking.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, { backgroundColor: '#E0F2FE' }]}>
                                    <Text style={[styles.cardTagText, { color: '#0369A1' }]}>Delivery & Takeaway</Text>
                                </View>
                                <Text style={styles.cardTitle}>Takeout & Home Delivery</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Multiple saved delivery addresses, takeaway pickup scheduling, and instant digital receipts delivered via SMS or WhatsApp.
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Section 2 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="gavel" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>2. Data Protection Roles</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        Under statutory data protection frameworks (including the Digital Personal Data Protection Act (DPDP), GDPR, and CCPA/CPRA):
                    </Text>

                    <View style={styles.subsectionCard}>
                        <View style={styles.subHeaderRow}>
                            <Text style={styles.subsectionTitle}>A. SavoryOps as Data Controller</Text>
                            <View style={[styles.cardTag, { backgroundColor: '#E0F2FE' }]}>
                                <Text style={[styles.cardTagText, { color: '#0369A1' }]}>Direct Account</Text>
                            </View>
                        </View>
                        <Text style={styles.subText}>
                            We act as a Data Controller for personal data you provide directly to create and manage your diner profile, phone authentication, app preferences, and customer support queries.
                        </Text>
                    </View>

                    <View style={[styles.subsectionCard, { marginTop: 12 }]}>
                        <View style={styles.subHeaderRow}>
                            <Text style={styles.subsectionTitle}>B. Restaurant Partner as Data Controller</Text>
                            <View style={[styles.cardTag, { backgroundColor: '#DCFCE7' }]}>
                                <Text style={[styles.cardTagText, { color: '#15803D' }]}>Order Fulfillment</Text>
                            </View>
                        </View>
                        <Text style={styles.subText}>
                            When you place food orders at a participating restaurant, that restaurant is the Data Controller for order preparation, billing, and food fulfillment. SavoryOps processes this transactional data on behalf of the restaurant.
                        </Text>
                    </View>
                </View>

                {/* Section 3 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="storage" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>3. Categories of Information We Collect</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        We practice strict data minimization and only collect information required to deliver your orders and manage your user account:
                    </Text>

                    <View style={styles.subsectionCard}>
                        <Text style={styles.subsectionTitle}>Diner & Customer Data</Text>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Account Credentials: </Text>Mobile phone number used for passwordless 6-digit SMS OTP verification, and optional user profile display name.
                            </Text>
                        </View>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Visual Profile Avatar: </Text>Optional profile photo uploaded strictly with your permission and stored securely on private AWS S3 buckets.
                            </Text>
                        </View>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Orders & Seating: </Text>Active table number, dine-in / takeaway / delivery preference, ordered dishes, customized modifiers (e.g. spice level, allergies), bill splits, and timestamps.
                            </Text>
                        </View>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Saved Delivery Addresses: </Text>Delivery addresses (street, city, state, postal code) you save for convenient takeout or delivery ordering.
                            </Text>
                        </View>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Receipt Preferences: </Text>Mobile phone destination for electronic receipt and tax invoice delivery via SMS or WhatsApp.
                            </Text>
                        </View>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Reviews & Ratings: </Text>Dish ratings, reviews, and feedback you submit to restaurants.
                            </Text>
                        </View>
                        <View style={styles.bulletItem}>
                            <View style={styles.bulletDot} />
                            <Text style={styles.bulletText}>
                                <Text style={styles.boldText}>Technical Telemetry: </Text>Device model, OS version, app version, and connection status necessary for real-time WebSocket order sync.
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Section 4 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="security" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>4. Mobile Device Runtime Permissions</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        Our app requests only the permissions necessary for core dining features, strictly with your explicit consent:
                    </Text>

                    <View style={styles.permissionCard}>
                        <View style={styles.permissionHeader}>
                            <MaterialIcons name="camera-alt" size={22} color="#10B981" />
                            <View style={styles.permissionTitleWrap}>
                                <Text style={styles.permissionTitle}>Camera</Text>
                                <Text style={styles.permissionTarget}>Table QR Code Scanning</Text>
                            </View>
                        </View>
                        <Text style={styles.permissionDesc}>
                            <Text style={styles.boldText}>Purpose: </Text>Scans table QR codes at restaurants to link your order to your physical table number.
                        </Text>
                        <Text style={styles.permissionData}>
                            <Text style={styles.boldText}>Data Handling: </Text>Processed locally in real-time. No images, videos, or camera feeds are ever recorded, saved, or uploaded.
                        </Text>
                    </View>

                    <View style={styles.permissionCard}>
                        <View style={styles.permissionHeader}>
                            <MaterialIcons name="photo-library" size={22} color="#3B82F6" />
                            <View style={styles.permissionTitleWrap}>
                                <Text style={styles.permissionTitle}>Photo Library / Gallery</Text>
                                <Text style={styles.permissionTarget}>Profile Avatar Upload (Optional)</Text>
                            </View>
                        </View>
                        <Text style={styles.permissionDesc}>
                            <Text style={styles.boldText}>Purpose: </Text>Allows choosing an optional avatar image for your user profile.
                        </Text>
                        <Text style={styles.permissionData}>
                            <Text style={styles.boldText}>Data Handling: </Text>Access is strictly limited to the single image you pick. Uploaded to private AWS S3 storage and removable at any time.
                        </Text>
                    </View>
                </View>

                {/* Section 5 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="smartphone" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>5. Passwordless Authentication & AWS SNS OTP</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        To eliminate password theft and account hijacking, SavoryOps uses a secure passwordless authentication system:
                    </Text>

                    <View style={styles.stepBox}>
                        <View style={styles.stepNumberBadge}>
                            <Text style={styles.stepNumberText}>1</Text>
                        </View>
                        <View style={styles.stepContent}>
                            <Text style={styles.stepTitle}>Verified Mobile Number</Text>
                            <Text style={styles.stepDesc}>
                                You sign in using your mobile phone number. No passwords are created, required, or stored.
                            </Text>
                        </View>
                    </View>

                    <View style={styles.stepBox}>
                        <View style={styles.stepNumberBadge}>
                            <Text style={styles.stepNumberText}>2</Text>
                        </View>
                        <View style={styles.stepContent}>
                            <Text style={styles.stepTitle}>Secure 6-Digit SMS OTP</Text>
                            <Text style={styles.stepDesc}>
                                An instant 6-digit verification code is generated and delivered securely via Amazon Web Services (AWS) Simple Notification Service (SNS).
                            </Text>
                        </View>
                    </View>

                    <View style={styles.stepBox}>
                        <View style={styles.stepNumberBadge}>
                            <Text style={styles.stepNumberText}>3</Text>
                        </View>
                        <View style={styles.stepContent}>
                            <Text style={styles.stepTitle}>Automatic Expiration & Rate Limits</Text>
                            <Text style={styles.stepDesc}>
                                Codes expire within 5 minutes, enforce a 60-second resend cooldown, and block brute-force attempts.
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Section 6 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="verified-user" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>6. Purpose of Data Processing & Lawful Bases</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        We process your data strictly under lawful bases:
                    </Text>

                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Contractual Performance: </Text>Sending orders to kitchen staff, tracking order status, managing table reservations, and generating itemized invoices.
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Legal Compliance: </Text>Generating fiscal tax invoices for food purchases as mandated by applicable tax authorities.
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Legitimate Interests: </Text>Preventing fraudulent orders and maintaining platform security.
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Consent: </Text>Sending digital receipts via SMS/WhatsApp and processing optional profile avatars.
                        </Text>
                    </View>
                </View>

                {/* Section 7 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="sync" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>7. Real-Time Order Synchronization & WebSockets</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        SavoryOps utilizes encrypted WebSockets (WSS TLS 1.3) to deliver live order updates:
                    </Text>

                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            When your order status changes (e.g. Preparing, Ready to Serve, Delivered), updates reflect on your screen with minimal latency.
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            WebSocket payloads carry strictly necessary order identifiers and are encrypted in transit.
                        </Text>
                    </View>
                </View>

                {/* Section 8 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="receipt-long" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>8. Tax Invoicing & Fiscal Record Keeping</Text>
                    </View>

                    <View style={styles.alertBox}>
                        <MaterialIcons name="info-outline" size={22} color="#0284C7" />
                        <View style={styles.alertContent}>
                            <Text style={styles.alertTitle}>Tax Invoicing Records</Text>
                            <Text style={styles.alertText}>
                                Invoices generated through the app include the restaurant’s official Tax ID and itemized breakdown for statutory fiscal compliance.
                            </Text>
                        </View>
                    </View>

                    <Text style={styles.paragraph}>
                        <Text style={styles.boldText}>Record Retention: </Text>Applicable commercial tax laws require restaurants to retain fiscal transaction invoices for statutory audit periods (typically 5 to 7 years). While your personal profile and avatar can be permanently purged at any time, raw historical transaction ledgers are retained in anonymized form to fulfill official audit requirements.
                    </Text>
                </View>

                {/* Section 9 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="dns" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>9. Cloud Infrastructure & Trusted Partners</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        We never sell, rent, or trade your personal data. We partner only with enterprise cloud providers under strict Data Processing Agreements:
                    </Text>

                    <View style={styles.gridContainer}>
                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, { backgroundColor: '#FFEDD5' }]}>
                                    <Text style={[styles.cardTagText, { color: '#C2410C' }]}>Cloud Host</Text>
                                </View>
                                <Text style={styles.cardTitle}>Amazon Web Services (AWS)</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Secure cloud infrastructure, encrypted S3 storage buckets, and enterprise data center security certified under ISO 27001 and SOC 2.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, { backgroundColor: '#DCFCE7' }]}>
                                    <Text style={[styles.cardTagText, { color: '#15803D' }]}>SMS Delivery</Text>
                                </View>
                                <Text style={styles.cardTitle}>AWS SNS</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Reliable delivery of 6-digit sign-in OTP codes with zero third-party marketing sharing.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, { backgroundColor: '#F3E8FF' }]}>
                                    <Text style={[styles.cardTagText, { color: '#7E22CE' }]}>Database</Text>
                                </View>
                                <Text style={styles.cardTitle}>Encrypted Cloud Storage</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Encrypted database engine with continuous backup snapshots and multi-tenant data isolation.
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Section 10 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="lock-outline" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>10. Security Controls & Data Protection</Text>
                    </View>

                    <View style={styles.subsectionCard}>
                        <Text style={styles.subsectionTitle}>End-to-End Encryption</Text>
                        <Text style={styles.subText}>
                            All data transmitted between the UserApp and our cloud servers is encrypted using modern TLS 1.3 standards. All stored databases and asset volumes are encrypted at rest with AES-256.
                        </Text>
                    </View>

                    <View style={[styles.subsectionCard, { marginTop: 12 }]}>
                        <Text style={styles.subsectionTitle}>Multi-Tenant Isolation</Text>
                        <Text style={styles.subText}>
                            Your personal account information is strictly partitioned, preventing unauthorized access across branches or accounts.
                        </Text>
                    </View>
                </View>

                {/* Section 11 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="delete-outline" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>11. Data Retention & Account Deletion</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        You have complete control over your account and personal data:
                    </Text>

                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Permanent Account Deletion: </Text>You can delete your account at any time directly in Settings &gt; Delete Account.
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Instant Data Purge: </Text>Upon OTP deletion confirmation, your profile, phone number, and avatar image on AWS S3 are immediately and permanently purged from active systems.
                        </Text>
                    </View>
                    <View style={styles.bulletItem}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>
                            <Text style={styles.boldText}>Backup Expiration: </Text>Automated encrypted backups purge deleted records within 90 days.
                        </Text>
                    </View>
                </View>

                {/* Section 12 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="gavel" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>12. Your Global Privacy Rights</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        Under DPDP, GDPR, CCPA/CPRA, you possess full privacy rights:
                    </Text>

                    <View style={styles.gridContainer}>
                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, { backgroundColor: '#DCFCE7' }]}>
                                    <Text style={[styles.cardTagText, { color: '#15803D' }]}>Access</Text>
                                </View>
                                <Text style={styles.cardTitle}>Right to Know & Access</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Request confirmation and an export of your personal information and order history.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, { backgroundColor: '#E0F2FE' }]}>
                                    <Text style={[styles.cardTagText, { color: '#0369A1' }]}>Correction</Text>
                                </View>
                                <Text style={styles.cardTitle}>Right to Rectification</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Update or correct your profile details anytime directly in the Edit Profile screen.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, { backgroundColor: '#FEE2E2' }]}>
                                    <Text style={[styles.cardTagText, { color: '#B91C1C' }]}>Erasure</Text>
                                </View>
                                <Text style={styles.cardTitle}>Right to Deletion</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Permanently purge your account and personal data anytime in Delete Account.
                            </Text>
                        </View>

                        <View style={styles.featureCard}>
                            <View style={styles.cardHeaderRow}>
                                <View style={[styles.cardTag, { backgroundColor: '#FEF3C7' }]}>
                                    <Text style={[styles.cardTagText, { color: '#B45309' }]}>Portability</Text>
                                </View>
                                <Text style={styles.cardTitle}>Data Portability</Text>
                            </View>
                            <Text style={styles.cardBody}>
                                Request a structured export of your account data by contacting our support team.
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Section 13 */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <View style={styles.iconBadge}>
                            <MaterialIcons name="mail-outline" size={20} color="#10B981" />
                        </View>
                        <Text style={styles.sectionTitle}>13. Data Protection Officer & Inquiries</Text>
                    </View>

                    <Text style={styles.paragraph}>
                        If you have questions or wish to exercise your data rights, contact our Data Protection Team:
                    </Text>

                    <TouchableOpacity
                        style={styles.contactCard}
                        onPress={handleEmailPress}
                        activeOpacity={0.8}
                    >
                        <View style={[styles.contactIconCircle, { backgroundColor: '#E0F2FE' }]}>
                            <MaterialIcons name="email" size={24} color="#0284C7" />
                        </View>
                        <View style={styles.contactDetails}>
                            <Text style={styles.contactRole}>Technical Support & Privacy Inquiries</Text>
                            <Text style={styles.contactValue}>info@savoryops.com</Text>
                            <Text style={styles.contactNote}>Account assistance and privacy queries</Text>
                        </View>
                        <MaterialIcons name="open-in-new" size={18} color="#94A3B8" />
                    </TouchableOpacity>

                    <View style={[styles.contactCard, { marginTop: 12 }]}>
                        <View style={[styles.contactIconCircle, { backgroundColor: '#DCFCE7' }]}>
                            <MaterialIcons name="location-on" size={24} color="#16A34A" />
                        </View>
                        <View style={styles.contactDetails}>
                            <Text style={styles.contactRole}>Headquarters</Text>
                            <Text style={styles.contactValue}>SavoryOps Technologies</Text>
                            <Text style={styles.contactNote}>Surat, Gujarat, India</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.bottomSpacer} />
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    backButton: { marginRight: 8,
    },
    container: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    contentContainer: {
        padding: 16,
        paddingBottom: 40,
    },
    headerCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 24,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
        elevation: 3,
        borderTopWidth: 5,
        borderTopColor: '#10B981',
    },
    headerBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        paddingVertical: 5,
        paddingHorizontal: 12,
        borderRadius: 999,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.25)',
        gap: 6,
    },
    headerBadgeText: {
        color: '#047857',
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    headerTitle: {
        fontSize: 28,
        fontWeight: '800',
        color: '#0F172A',
        marginBottom: 10,
        letterSpacing: -0.5,
    },
    highlightText: {
        color: '#10B981',
    },
    headerSubtitle: {
        fontSize: 14,
        lineHeight: 22,
        color: '#64748B',
        marginBottom: 16,
    },
    metaRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        paddingTop: 16,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    metaPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    metaLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#334155',
    },
    metaValue: {
        fontSize: 12,
        color: '#64748B',
    },
    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 20,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 14,
        gap: 10,
    },
    iconBadge: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    sectionTitle: {
        flex: 1,
        fontSize: 17,
        fontWeight: '800',
        color: '#0F172A',
        lineHeight: 23,
    },
    paragraph: {
        fontSize: 14,
        lineHeight: 22,
        color: '#475569',
        marginBottom: 14,
    },
    boldText: {
        fontWeight: '700',
        color: '#1E293B',
    },
    linkText: {
        color: '#10B981',
        fontWeight: '600',
        textDecorationLine: 'underline',
    },
    gridContainer: {
        gap: 12,
        marginTop: 6,
    },
    featureCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    cardHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    cardTag: {
        paddingVertical: 3,
        paddingHorizontal: 8,
        borderRadius: 6,
    },
    cardTagText: {
        fontSize: 10,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    cardTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0F172A',
        flex: 1,
    },
    cardBody: {
        fontSize: 13,
        lineHeight: 20,
        color: '#64748B',
    },
    subsectionCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        borderLeftWidth: 3,
        borderLeftColor: '#10B981',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    subHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
        gap: 8,
    },
    subsectionTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0F172A',
        flex: 1,
        marginBottom: 6,
    },
    subText: {
        fontSize: 13,
        lineHeight: 20,
        color: '#475569',
        marginBottom: 8,
    },
    bulletItem: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 8,
        gap: 8,
    },
    bulletDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#10B981',
        marginTop: 7,
    },
    bulletText: {
        flex: 1,
        fontSize: 13,
        lineHeight: 20,
        color: '#475569',
    },
    permissionCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    permissionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 8,
    },
    permissionTitleWrap: {
        flex: 1,
    },
    permissionTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0F172A',
    },
    permissionTarget: {
        fontSize: 11,
        color: '#64748B',
        fontWeight: '500',
    },
    permissionDesc: {
        fontSize: 13,
        lineHeight: 19,
        color: '#475569',
        marginBottom: 6,
    },
    permissionData: {
        fontSize: 12,
        lineHeight: 18,
        color: '#64748B',
    },
    stepBox: {
        flexDirection: 'row',
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
        alignItems: 'flex-start',
    },
    stepNumberBadge: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#10B981',
        justifyContent: 'center',
        alignItems: 'center',
    },
    stepNumberText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '800',
    },
    stepContent: {
        flex: 1,
    },
    stepTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0F172A',
        marginBottom: 4,
    },
    stepDesc: {
        fontSize: 13,
        lineHeight: 19,
        color: '#64748B',
    },
    alertBox: {
        flexDirection: 'row',
        backgroundColor: '#F0F9FF',
        borderRadius: 12,
        padding: 14,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#BAE6FD',
        gap: 10,
        alignItems: 'flex-start',
    },
    alertContent: {
        flex: 1,
    },
    alertTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0369A1',
        marginBottom: 4,
    },
    alertText: {
        fontSize: 12,
        lineHeight: 18,
        color: '#0C4A6E',
    },
    contactCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    contactIconCircle: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
    },
    contactDetails: {
        flex: 1,
    },
    contactRole: {
        fontSize: 12,
        color: '#64748B',
        fontWeight: '500',
        marginBottom: 2,
    },
    contactValue: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0F172A',
        marginBottom: 2,
    },
    contactNote: {
        fontSize: 11,
        color: '#94A3B8',
    },
    bottomSpacer: {
        height: 40,
    },
});

export default PrivacyPolicyScreen;