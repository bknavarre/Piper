import UIKit
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    // ===== Pass 28: paste INSIDE class AppDelegate in ios/App/App/AppDelegate.swift =====
    // Replace the existing empty  func applicationDidBecomeActive(_ application: UIApplication) { ... }
    // with this version (keep only ONE applicationDidBecomeActive in the file).

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Backup path: if the Share Extension saved a link but couldn't open Piper, import it now.
        let store = UserDefaults(suiteName: "group.com.mypiperapp.piper")
        guard let link = store?.string(forKey: "pendingShareURL") else { return }
        let savedAt = store?.double(forKey: "pendingShareURL.at") ?? 0
        store?.removeObject(forKey: "pendingShareURL")
        store?.removeObject(forKey: "pendingShareURL.at")
        if savedAt > 0 && Date().timeIntervalSince1970 - savedAt > 60 * 60 * 24 { return }   // ignore links older than a day

        var parts = URLComponents()
        parts.scheme = "piper"
        parts.host = "import"
        parts.queryItems = [URLQueryItem(name: "url", value: link)]
        guard let url = parts.url else { return }
        // Give the web view a moment to load on a cold start, then pass the link to Piper.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
            _ = ApplicationDelegateProxy.shared.application(application, open: url, options: [:])
        }
    }


    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}
