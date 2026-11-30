//  Piper Share Extension (Pass 28)
//  Shows "Piper" in the iPhone share sheet. It takes the web link that was shared,
//  saves it in the shared App Group (backup), and opens Piper with piper://import?url=...
import UIKit
import UniformTypeIdentifiers

let PIPER_APP_GROUP = "group.com.mypiperapp.piper"
let PIPER_PENDING_KEY = "pendingShareURL"

final class ShareViewController: UIViewController {

    private let card = UIView()
    private let label = UILabel()
    private let spinner = UIActivityIndicatorView(style: .medium)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor.black.withAlphaComponent(0.25)
        card.backgroundColor = UIColor(red: 0.99, green: 0.98, blue: 0.97, alpha: 1)
        card.layer.cornerRadius = 20
        card.translatesAutoresizingMaskIntoConstraints = false
        label.text = "Sending to Piper…"
        label.font = .systemFont(ofSize: 17, weight: .semibold)
        label.textColor = UIColor(red: 0.20, green: 0.27, blue: 0.19, alpha: 1)
        label.numberOfLines = 0
        label.textAlignment = .center
        label.translatesAutoresizingMaskIntoConstraints = false
        spinner.translatesAutoresizingMaskIntoConstraints = false
        spinner.startAnimating()
        view.addSubview(card)
        card.addSubview(spinner)
        card.addSubview(label)
        NSLayoutConstraint.activate([
            card.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            card.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            card.widthAnchor.constraint(equalToConstant: 260),
            spinner.topAnchor.constraint(equalTo: card.topAnchor, constant: 22),
            spinner.centerXAnchor.constraint(equalTo: card.centerXAnchor),
            label.topAnchor.constraint(equalTo: spinner.bottomAnchor, constant: 12),
            label.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 18),
            label.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -18),
            label.bottomAnchor.constraint(equalTo: card.bottomAnchor, constant: -22),
        ])
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        findSharedLink { [weak self] link in
            DispatchQueue.main.async { self?.finish(with: link) }
        }
    }

    // MARK: - Read what was shared (a web link, or text that contains one)

    private func findSharedLink(_ done: @escaping (String?) -> Void) {
        let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? [])
            .flatMap { $0.attachments ?? [] }
        let urlType = UTType.url.identifier
        let textType = UTType.plainText.identifier

        if let p = providers.first(where: { $0.hasItemConformingToTypeIdentifier(urlType) }) {
            p.loadItem(forTypeIdentifier: urlType, options: nil) { item, _ in
                if let u = item as? URL, u.scheme?.hasPrefix("http") == true { return done(u.absoluteString) }
                if let s = item as? String { return done(Self.firstLink(in: s)) }
                done(nil)
            }
            return
        }
        if let p = providers.first(where: { $0.hasItemConformingToTypeIdentifier(textType) }) {
            p.loadItem(forTypeIdentifier: textType, options: nil) { item, _ in
                done(Self.firstLink(in: (item as? String) ?? ""))
            }
            return
        }
        done(nil)
    }

    private static func firstLink(in text: String) -> String? {
        guard let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue) else { return nil }
        let range = NSRange(text.startIndex..., in: text)
        return detector.matches(in: text, options: [], range: range)
            .compactMap { $0.url }
            .first(where: { $0.scheme?.hasPrefix("http") == true })?
            .absoluteString
    }

    // MARK: - Hand the link to Piper

    private func finish(with link: String?) {
        guard let link = link else {
            spinner.stopAnimating()
            label.text = "Piper couldn’t find a recipe link in what you shared."
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) { [weak self] in
                self?.extensionContext?.completeRequest(returningItems: [], completionHandler: nil)
            }
            return
        }

        // Backup: Piper also picks this up the next time it opens.
        let store = UserDefaults(suiteName: PIPER_APP_GROUP)
        store?.set(link, forKey: PIPER_PENDING_KEY)
        store?.set(Date().timeIntervalSince1970, forKey: PIPER_PENDING_KEY + ".at")

        var parts = URLComponents()
        parts.scheme = "piper"
        parts.host = "import"
        parts.queryItems = [URLQueryItem(name: "url", value: link)]
        guard let open = parts.url else { return close(saved: true) }

        let opened = openContainingApp(open)
        if opened {
            // The app will take the link from the URL, so clear the backup.
            store?.removeObject(forKey: PIPER_PENDING_KEY)
            extensionContext?.completeRequest(returningItems: [], completionHandler: nil)
        } else {
            close(saved: true)
        }
    }

    private func close(saved: Bool) {
        spinner.stopAnimating()
        label.text = saved ? "Saved! Open Piper to finish importing." : "Something went wrong. Please try again."
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.4) { [weak self] in
            self?.extensionContext?.completeRequest(returningItems: [], completionHandler: nil)
        }
    }

    /// Extensions can't call UIApplication.shared, so walk the responder chain to reach the app object.
    @discardableResult
    private func openContainingApp(_ url: URL) -> Bool {
        var responder: UIResponder? = self
        while let r = responder {
            if let app = r as? UIApplication {
                app.open(url, options: [:], completionHandler: nil)
                return true
            }
            responder = r.next
        }
        return false
    }
}

