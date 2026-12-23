const theme = {
    colors: {
        // Primary Brand Colors
        primary: '#8AB17D',
        primaryLight: '#A5C794',
        primaryDark: '#6F9A61',
        
        // Secondary Colors
        secondary: '#F5F5DC',
        
        // Background Colors
        backgroundLight: '#FFFFFF',
        backgroundDark: '#F0E8D0',
        backgroundGray: '#F5F5F5',
        
        // Text Colors
        text: '#FFFFFF',
        textPrimary: '#333333',
        textSecondary: '#3D5A3C',
        textTertiary: '#666666',
        textLight: '#999999',
        textMuted: '#AAAAAA',
        textDark: '#1A1A1A',
        
        // Accent Colors
        accent: '#28a745',
        accentDark: '#218838',
        
        // Status Colors
        success: '#28a745',
        error: '#dc3545',
        warning: '#ffc107',
        
        // Border Colors
        border: '#ccc',
        borderLight: '#E0E0E0',
        
        // Overlay & Shadow
        overlay: 'rgba(0, 0, 0, 0.5)',
        
        // Card & Surface
        card: '#FFFFFF',
        
        // Input & Interactive
        inputBackground: '#F8F8F8',
        
        // Gradient Colors
        gradientStart: '#28a745',
        gradientEnd: '#20c997',
        gradientPrimaryStart: '#8AB17D',
        gradientPrimaryEnd: '#6F9A61',
    },
    
    fontSizes: {
        // Base Font Sizes
        xs: 10,
        sm: 12,
        base: 14,
        md: 16,
        lg: 18,
        xl: 20,
        xxl: 24,
        
        // Semantic Font Sizes
        small: 12,
        body: 14,
    },
    
    fontWeights: {
        medium: '500',
        semibold: '600',
        bold: '700',
        extrabold: '800',
    },
    
    fontFamily: {
        default: 'Poppins',
    },
    
    spacing: {
        xs: 4,
        sm: 8,
        md: 12,
        base: 16,
        lg: 20,
        xl: 24,
        xxxl: 40,
        huge: 48,
    },
    
    borderRadius: {
        xs: 4,
        sm: 6,
        md: 8,
        base: 10,
        lg: 12,
        xl: 16,
        xxl: 20,
        round: 50,
    },
    
    shadows: {
        small: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.1,
            shadowRadius: 2,
            elevation: 2,
        },
        medium: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.15,
            shadowRadius: 4,
            elevation: 4,
        },
        large: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.2,
            shadowRadius: 6,
            elevation: 6,
        },
        xl: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.25,
            shadowRadius: 8,
            elevation: 8,
        },
    },
    
    iconSizes: {
        xxl: 40,
        xxxl: 50,
    },
};

export default theme;
